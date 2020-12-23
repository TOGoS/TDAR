#[macro_use]
extern crate vst;
extern crate math;
extern crate rand;

use rand::random;
use std::sync::Arc;
use vst::api::{Events, Supported};
use vst::buffer::AudioBuffer;
use vst::event::Event;
use vst::plugin::{CanDo, Category, HostCallback, Info, Plugin, PluginParameters};
use vst::util::AtomicFloat;

// Bewtween versions, this should be "<next version>-dev":
const VERSION: &'static str = "0.0.16-dev";

// DONE (0.0.6): Overdrive clipping
// DONE (0.0.7): Pameterize overdrive
// DONE (0.0.8): Pre-overdrive noise
// DONE (0.0.9): Crappy sample-based smoothing (will have different effect depending on bitrate)
// DONE (0.0.10): Polyphony - an arraay of voices!
// DONE (0.0.11): Non-zero attack/release time
// DONE (0.0.12): Multiple voices with detuning
// DONE (0.0.13): TODO: Detune left/right channels (maybe less at low frequencies)
// DONE (0.0.14, by switching phase from f32 to f64): Fix that things get very out of whack after sitting overnight
// DONE (0.0.15): Treat amplitude parameters as dB, convert accordingly, use NewType idiom (struct Decibels(f32)) to enforce conversion
// TODO: Make unison parameters
// TODO: Mono - allow more than one key to be pressed without messing things up!
// TODO: Alternate shapes
// TODO: start waveform at note_on

struct Flicks(i64);

impl Flicks {
    const PER_SECOND: i32 = 705600000;
    fn from_samples(samples: usize, rate: f64) -> Self {
        Self((samples as f64 / rate).round() as i64)
    }
    fn from_seconds(seconds: f64) -> Self {
        Self((seconds * Self::PER_SECOND as f64) as i64)
    }
}

struct Decibels {
    db_value: f32,
}

impl Decibels {
    const fn new(db_value: f32) -> Self {
        Self { db_value: db_value }
    }
    fn from_amplitude(a: f32) -> Self {
        Self::new(20f32 * a.log10())
    }
    fn to_amplitude(&self) -> f32 {
        10f32.powf(self.db_value / 20f32)
    }
}

#[cfg(test)]
mod tests {
    use super::Decibels;

    #[test]
    fn test_db() {
        let a: f32 = 100f32; // Should be able to get exact answers for x where log10(x) is an integer
        let d = Decibels::from_amplitude(a);
        assert_eq!(a, d.to_amplitude());
    }
}

#[repr(u8)]
#[derive(Clone, Copy, PartialEq)]
enum ADSRState {
    ATTACK,
    DECAY,
    SUSTAIN,
    RELEASE,
    DEAD,
}

struct ADSR {
    initial_level: f32,
    attack_duration: f32,
    attack_shape: f32,
    post_attack_level: f32,
    decay_duration: f32,
    decay_shape: f32,
    sustain_level: f32,
    release_duration: f32,
    release_shape: f32,
}

fn curve_value_at(v0: f32, v1: f32, dur: f32, pwr: f32, time: f32) -> f32 {
    // For now just linear interpolate, ignoring _pwr.
    let vdiff = v1 - v0;
    let trat = time / dur;
    //v0 + vdiff * trat
    if trat < 0f32 || trat > 1f32 {
        panic!(
            "trat = {}, outside the expected range of 0-1.  dur={}, time={}",
            trat, dur, time
        );
    }
    v0 + (vdiff * f32::powf(trat, pwr))
}

impl ADSR {
    /// Given an initial state and time offset since the beginning of the state,
    /// find and return the final state and offset from its beginning
    /// corresponding to that same point along the envelope
    fn updated_state_offset(&self, mut state: ADSRState, mut time: f32) -> (ADSRState, f32) {
        loop {
            match state {
                ADSRState::DEAD => {
                    return (ADSRState::DEAD, 0f32);
                }
                ADSRState::ATTACK => {
                    if time < self.attack_duration {
                        return (state, time);
                    }
                    state = ADSRState::DECAY;
                    time -= self.attack_duration;
                }
                ADSRState::DECAY => {
                    if time < self.decay_duration {
                        return (state, time);
                    }
                    state = ADSRState::SUSTAIN;
                    time -= self.attack_duration;
                }
                ADSRState::SUSTAIN => {
                    // Turned off by an event, not by time passing
                    return (state, time);
                }
                ADSRState::RELEASE => {
                    return if time < self.release_duration {
                        (state, time)
                    } else {
                        (ADSRState::DEAD, 0f32)
                    }
                }
            }
        }
    }

    fn level_within_state(&self, state: ADSRState, time: f32) -> f32 {
        match state {
            ADSRState::DEAD => {
                return 0f32;
            }
            ADSRState::ATTACK => {
                return curve_value_at(
                    self.initial_level,
                    self.post_attack_level,
                    self.attack_duration,
                    self.attack_shape,
                    time,
                );
            }
            ADSRState::DECAY => {
                return curve_value_at(
                    self.post_attack_level,
                    self.sustain_level,
                    self.decay_duration,
                    self.decay_shape,
                    time,
                );
            }
            ADSRState::SUSTAIN => {
                return self.sustain_level;
            }
            ADSRState::RELEASE => {
                return curve_value_at(
                    self.sustain_level,
                    0f32,
                    self.release_duration,
                    self.release_shape,
                    time,
                );
            }
        }
    }

    /** Get the value of the ADSR curve at the given time after the start of the given state */
    fn value_at_state_offset(&self, state: ADSRState, time: f32) -> f32 {
        let (state, time) = self.updated_state_offset(state, time);
        self.level_within_state(state, time)
    }

    fn value_at(&self, time: f32) -> f32 {
        self.value_at_state_offset(ADSRState::ATTACK, time)
    }
}

impl Default for ADSR {
    fn default() -> Self {
        Self {
            initial_level: 0f32,
            attack_duration: 0.01f32,
            attack_shape: 2f32,
            post_attack_level: 1.0f32,
            decay_duration: 0.3f32,
            decay_shape: 0.5f32,
            sustain_level: 0.75f32,
            release_duration: 0.1f32,
            release_shape: 0.3f32,
        }
    }
}

struct Voice {
    /** The MIDI note number, used to associate on/off events */
    note: u8,
    state: ADSRState,
    /** Sample at which the state was last changed */
    state_sample_offset: usize,
    //velocity: f32,
    pitch: f32, // In Hz
    /** Accumulator, used for smoothing **/
    accum_r: f32,
    accum_l: f32,
}

impl Voice {
    fn update_state(&mut self, adsr: &ADSR, to_sample: usize, sample_rate: f32) {
        let (new_state, new_state_time) = adsr.updated_state_offset(
            self.state,
            (to_sample - self.state_sample_offset) as f32 / sample_rate,
        );
        self.state = new_state;
        self.state_sample_offset = to_sample - (new_state_time * sample_rate) as usize;
    }
}

impl Default for Voice {
    fn default() -> Self {
        Self {
            note: 0,
            state: ADSRState::DEAD,
            state_sample_offset: 0,
            pitch: 400.0,
            accum_r: 0.0,
            accum_l: 0.0,
        }
    }
}

#[derive(Default)]
struct RustVSTDemo {
    sample_rate: f32,
    sample_offset: usize,

    params: Arc<SynthParameters>,

    voices: Vec<Voice>,
}

struct AtomicDecibels {
    atomic_float: AtomicFloat,
}
impl AtomicDecibels {
    fn new(v: Decibels) -> Self {
        Self {
            atomic_float: AtomicFloat::new(v.db_value),
        }
    }
    fn get(&self) -> Decibels {
        Decibels::new(self.atomic_float.get())
    }
    fn set(&self, v: Decibels) {
        self.atomic_float.set(v.db_value)
    }
}

struct DecibelParameterMapping {
    min_db: Decibels,
    max_db: Decibels,
}
impl DecibelParameterMapping {
    fn encode(&self, value: Decibels) -> f32 {
        (value.db_value - self.min_db.db_value) / (self.max_db.db_value - self.min_db.db_value)
    }
    fn decode(&self, param_value: f32) -> Decibels {
        Decibels::new(
            param_value * (self.max_db.db_value - self.min_db.db_value) + self.min_db.db_value,
        )
    }
}

struct QuadraticParameterMapping {
    exponent: f32,
    multiplier: f32,
}
impl QuadraticParameterMapping {
    fn encode(&self, value: f32) -> f32 {
        (value / self.multiplier).powf(1.0 / self.exponent)
    }
    fn decode(&self, param_value: f32) -> f32 {
        (param_value).powf(self.exponent) * self.multiplier
    }
}

struct SynthParameters {
    attack_duration: AtomicFloat,
    decay_duration: AtomicFloat,
    sustain_level: AtomicDecibels,
    release_duration: AtomicFloat,

    noise_level: AtomicDecibels,
    overdrive_gain: AtomicDecibels,
    overdrive_wet: AtomicFloat,

    smoothing: AtomicFloat,
}

impl SynthParameters {
    fn get_amp_adsr(&self) -> ADSR {
        ADSR {
            attack_duration: self.attack_duration.get(),
            decay_duration: self.decay_duration.get(),
            sustain_level: self.sustain_level.get().to_amplitude(),
            release_duration: self.release_duration.get(),
            ..ADSR::default()
        }
    }
}

impl Default for SynthParameters {
    fn default() -> Self {
        Self {
            attack_duration: AtomicFloat::new(0.001f32),
            decay_duration: AtomicFloat::new(0.1f32),
            sustain_level: AtomicDecibels::new(Decibels::new(-3.0)),
            release_duration: AtomicFloat::new(0.1f32),
            overdrive_gain: AtomicDecibels::new(Decibels::new(6.0)),
            overdrive_wet: AtomicFloat::new(1f32),
            noise_level: AtomicDecibels::new(Decibels::new(-20.0)),
            smoothing: AtomicFloat::new(0.75f32),
        }
    }
}

const MAX_GAIN: f32 = 10f32;
const MAX_DURATION: f32 = 10f32;

const SUSTAIN_PMAP: DecibelParameterMapping = DecibelParameterMapping {
    min_db: Decibels::new(-64.0),
    max_db: Decibels::new(6.0),
};
const OVERDRIVE_GAIN_PMAP: DecibelParameterMapping = DecibelParameterMapping {
    min_db: Decibels::new(0.0),
    max_db: Decibels::new(64.0),
};
const NOISE_LEVEL_PMAP: DecibelParameterMapping = DecibelParameterMapping {
    min_db: Decibels::new(-64.0),
    max_db: Decibels::new(0.0),
};

impl PluginParameters for SynthParameters {
    fn get_parameter_name(&self, index: i32) -> String {
        match index {
            0 => "Overdrive Gain",
            1 => "Overdrive Dry/Wet",
            2 => "Noise Level",
            3 => "Smoothing",
            4 => "Attack Duration",
            5 => "Decay Duration",
            6 => "Sustain Level",
            7 => "Release Duration",
            _ => "",
        }
        .to_string()
    }

    fn get_parameter_label(&self, index: i32) -> String {
        match index {
            0 => "dB",
            1 => "%",
            2 => "dB",
            3 => "%",
            4 => "s",
            5 => "s",
            6 => "dB",
            7 => "s",
            _ => "",
        }
        .to_string()
    }

    fn get_parameter_text(&self, index: i32) -> String {
        match index {
            0 => format!("{:.1}", self.overdrive_gain.get().db_value),
            1 => format!("{:.1}", self.overdrive_wet.get() * 100.0),
            2 => format!("{:.1}", self.noise_level.get().db_value),
            3 => format!("{:.1}", self.smoothing.get() * 100.0),
            4 => format!("{:.2}", self.attack_duration.get()),
            5 => format!("{:.2}", self.decay_duration.get()),
            6 => format!("{:.1}", self.sustain_level.get().db_value),
            7 => format!("{:.2}", self.release_duration.get()),
            _ => "".to_string(),
        }
    }

    fn get_parameter(&self, index: i32) -> f32 {
        match index {
            0 => OVERDRIVE_GAIN_PMAP.encode(self.overdrive_gain.get()),
            1 => self.overdrive_wet.get(),
            2 => NOISE_LEVEL_PMAP.encode(self.noise_level.get()),
            3 => self.smoothing.get(),
            4 => self.attack_duration.get() / MAX_DURATION,
            5 => self.decay_duration.get() / MAX_DURATION,
            6 => SUSTAIN_PMAP.encode(self.sustain_level.get()),
            7 => self.release_duration.get() / MAX_DURATION,
            _ => 0.0,
        }
    }

    fn set_parameter(&self, index: i32, val: f32) {
        match index {
            0 => self.overdrive_gain.set(OVERDRIVE_GAIN_PMAP.decode(val)),
            1 => self.overdrive_wet.set(val),
            2 => self.noise_level.set(NOISE_LEVEL_PMAP.decode(val)),
            3 => self.smoothing.set(val),
            4 => self.attack_duration.set(val * MAX_DURATION),
            5 => self.decay_duration.set(val * MAX_DURATION),
            6 => self.sustain_level.set(SUSTAIN_PMAP.decode(val)),
            7 => self.release_duration.set(val * MAX_DURATION),
            _ => (),
        }
    }
}

fn clamp(val: f32, min: f32, max: f32) -> f32 {
    if val < min {
        min
    } else if val > max {
        max
    } else {
        val
    }
}

type OscPhase = f64;

trait Osc {
    fn value_at(&self, t: OscPhase) -> f32;
}

struct SnapeOsc {
    overdrive_gain: f32,
    noise_level: f32,
    overdrive_wet: f32,
}
impl Osc for SnapeOsc {
    fn value_at(&self, t: OscPhase) -> f32 {
        let t_floor = t.floor();
        let t_subphase: f32 = (t - t_floor) as f32;
        let wave_val: f32 = t_subphase * 2f32 - 1f32;
        let noise_val: f32 = self.noise_level * random::<f32>();
        let pre_overdrive_val = wave_val * (1f32 - noise_val);
        let overdrive_val: f32 = clamp(pre_overdrive_val * self.overdrive_gain, -1f32, 1f32);
        pre_overdrive_val * (1f32 - self.overdrive_wet) + overdrive_val * self.overdrive_wet
    }
}

struct Unison {
    /// Number of copies of the waveform on each side
    n: u8,
    /// Relative frequency of next higher unison wave
    detune_factor: f64,
    /// Amplitude of next wave
    amplitude_factor: f32,
}
impl Unison {
    fn value_at<O: Osc>(&self, osc: &O, t: OscPhase) -> f32 {
        let mut total = osc.value_at(t);
        let mut unison_t: OscPhase;
        let mut unison_amp: f32;
        unison_t = t;
        unison_amp = 1.0;
        for _sn in 0..self.n {
            unison_t *= self.detune_factor as f64;
            unison_amp *= self.amplitude_factor;
            total += unison_amp * osc.value_at(unison_t);
        }
        unison_t = t;
        unison_amp = 1.0;
        for _sn in 0..self.n {
            unison_t /= self.detune_factor as f64;
            unison_amp *= self.amplitude_factor;
            total += unison_amp * osc.value_at(unison_t);
        }
        total
    }
}

fn cent_to_detune_factor(cent: f64) -> f64 {
    2f64.powf(cent / 1200.0)
}

impl Plugin for RustVSTDemo {
    fn get_info(&self) -> Info {
        Info {
            name: format!("Rust VST Demo v{version}", version = VERSION).to_string(),
            unique_id: 1690619057,
            midi_inputs: 1,
            inputs: 0,
            outputs: 2,
            parameters: 9,
            category: Category::Synth,
            ..Default::default()
        }
    }

    fn new(_hcb: HostCallback) -> Self {
        return Self {
            ..Default::default()
        };
    }

    // It's good to tell our host what our plugin can do.
    // Some VST hosts might not send any midi events to our plugin
    // if we don't explicitly tell them that the plugin can handle them.
    fn can_do(&self, can_do: CanDo) -> Supported {
        match can_do {
            // Tell our host that the plugin supports receiving MIDI messages
            CanDo::ReceiveMidiEvent => Supported::Yes,
            // Maybe it also supports ather things
            _ => Supported::Maybe,
        }
    }

    fn set_sample_rate(&mut self, rate: f32) {
        self.sample_rate = rate;
    }

    fn get_parameter_object(&mut self) -> Arc<dyn PluginParameters> {
        Arc::clone(&self.params) as Arc<dyn PluginParameters>
    }

    fn process_events(&mut self, events: &Events) {
        let adsr = self.params.get_amp_adsr();
        for voice in &mut self.voices {
            voice.update_state(&adsr, self.sample_offset, self.sample_rate);
        }
        self.voices.retain(|voice: &Voice| match voice.state {
            ADSRState::DEAD => false,
            _ => true,
        });

        for event in events.events() {
            match event {
                Event::Midi(ev) => {
                    // See https://www.midi.org/specifications/item/table-1-summary-of-midi-message
                    match ev.data[0] {
                        // Note on
                        144 => {
                            let midfreq: f32 = 440f32;
                            let notenum = ev.data[1];
                            self.voices.push(Voice {
                                note: notenum,
                                state: ADSRState::ATTACK,
                                pitch: (midfreq / 32f32) * 2f32.powf((notenum - 9) as f32 / 12f32),
                                state_sample_offset: self.sample_offset,
                                ..Voice::default()
                            });
                        }
                        // Note off
                        128 => {
                            let notenum = ev.data[1];
                            for voice in &mut self.voices {
                                if voice.note == notenum && voice.state != ADSRState::RELEASE {
                                    voice.state = ADSRState::RELEASE;
                                    voice.state_sample_offset = self.sample_offset;
                                }
                            }
                        }
                        // Pitch is in data[1]
                        _ => (),
                    }
                }
                _ => (),
            }
        }
    }

    fn process(&mut self, buffer: &mut AudioBuffer<f32>) {
        let (_, mut output_buffer) = buffer.split();

        for output_channel in output_buffer.into_iter() {
            for output_sample in output_channel {
                *output_sample = 0f32;
            }
        }

        let smoothing = self.params.smoothing.get();
        let accum_wet = f32::powf(smoothing, 1f32 / 4f32);
        let accum_dry = 1f32 - accum_wet;

        let snapeosc: SnapeOsc = SnapeOsc {
            overdrive_gain: self.params.overdrive_gain.get().to_amplitude(),
            overdrive_wet: self.params.overdrive_wet.get(),
            noise_level: self.params.noise_level.get().to_amplitude(),
        };
        let unison: Unison = Unison {
            n: 2,
            detune_factor: cent_to_detune_factor(5.0),
            amplitude_factor: 0.5,
        };
        let left_detune_factor = cent_to_detune_factor(5.0);
        let right_detune_factor = 1.0 / left_detune_factor;

        let amp_adsr = self.params.get_amp_adsr();

        for voice in &mut self.voices {
            let mut channel_num: u8 = 0;
            for output_channel in output_buffer.into_iter() {
                let mut samplenum = self.sample_offset;
                let accum: &mut f32 = match channel_num {
                    0 => &mut voice.accum_l,
                    _ => &mut voice.accum_r,
                };
                let channel_detune = match channel_num {
                    0 => left_detune_factor,
                    _ => right_detune_factor,
                };
                for output_sample in output_channel {
                    // TODO: Avoid searching from the beginning for each sample
                    let amp_level = amp_adsr.value_at_state_offset(
                        voice.state,
                        (samplenum - voice.state_sample_offset) as f32 / self.sample_rate as f32,
                    );

                    let new_value = amp_level
                        * unison.value_at(
                            &snapeosc,
                            channel_detune * voice.pitch as f64 * samplenum as f64
                                / self.sample_rate as f64,
                        );

                    *accum = *accum * accum_wet + new_value * accum_dry;
                    *output_sample += *accum;
                    samplenum += 1;
                }
                channel_num += 1;
            }
        }
        self.sample_offset += buffer.samples();
    }
}

plugin_main!(RustVSTDemo);
