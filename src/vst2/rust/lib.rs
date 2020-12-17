#[macro_use]
extern crate vst;
extern crate math;
extern crate rand;

use math::round::floor;
use rand::random;
use std::sync::Arc;
use vst::api::{Events, Supported};
use vst::buffer::AudioBuffer;
use vst::event::Event;
use vst::plugin::{CanDo, Category, HostCallback, Info, Plugin, PluginParameters};
use vst::util::AtomicFloat;

const VERSION: &'static str = "0.0.10";

// DONE (0.0.6): Overdrive clipping
// DONE (0.0.7): Pameterize overdrive
// DONE (0.0.8): Pre-overdrive noise
// DONE (0.0.9): Crappy sample-based smoothing (will have different effect depending on bitrate)
// TODO: Mono - allow more than one key to be pressed without messing things up!
// TODO: Polyphony - an arraay of voices!
// TODO: Alternate shapes
// TODO: start waveform at note_on
// TODO: Non-zero attack/release time

enum VoiceState {
    OFF,
    ATTACK,
    DECAY,
    SUSTAIN,
    RELEASE,
}

struct ASDR {
    attack_time: f32,
    decay_time: f32,
    sustain_level: f32,
    release_time: f32,
}

struct Voice {
    /** The MIDI note number, used to associate on/off events */
    note: u8,
    state: VoiceState,
    /** Sample at which the state was last changed */
    state_sample_offset: usize,
    //velocity: f32,
    pitch: f64, // In Hz
    /** Accumulator, used for smoothing **/
    accum_r: f32,
    accum_l: f32,
}

impl Default for Voice {
    fn default() -> Self {
        Self {
            note: 0,
            state: VoiceState::OFF,
            state_sample_offset: 0,
            pitch: 400f64,
            accum_r: 0f32,
            accum_l: 0f32,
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

struct SynthParameters {
    attack_time: AtomicFloat,
    decay_time: AtomicFloat,
    sustain_level: AtomicFloat,
    release_time: AtomicFloat,

    noise_level: AtomicFloat,
    overdrive_gain: AtomicFloat,
    overdrive_wet: AtomicFloat,

    smoothing: AtomicFloat,
}

impl Default for SynthParameters {
    fn default() -> Self {
        Self {
            attack_time: AtomicFloat::new(0.001f32),
            decay_time: AtomicFloat::new(0.1f32),
            sustain_level: AtomicFloat::new(0.9f32),
            release_time: AtomicFloat::new(0.1f32),
            overdrive_gain: AtomicFloat::new(4f32),
            overdrive_wet: AtomicFloat::new(1f32),
            noise_level: AtomicFloat::new(0.25f32),
            smoothing: AtomicFloat::new(0.75f32),
        }
    }
}

const MAX_GAIN: f32 = 10f32;

impl PluginParameters for SynthParameters {
    fn get_parameter(&self, index: i32) -> f32 {
        match index {
            0 => self.overdrive_gain.get() / MAX_GAIN,
            1 => self.overdrive_wet.get(),
            2 => self.noise_level.get(),
            3 => self.smoothing.get(),
            _ => 0.0,
        }
    }

    fn get_parameter_text(&self, index: i32) -> String {
        match index {
            0 => format!("{:.2}", self.overdrive_gain.get()),
            1 => format!("{:.1}%", self.overdrive_wet.get() * 100.0),
            2 => format!("{:.2}", self.noise_level.get()),
            3 => format!("{:.2}", self.smoothing.get()),
            _ => "".to_string(),
        }
    }

    fn get_parameter_name(&self, index: i32) -> String {
        match index {
            0 => "Overdrive Gain",
            1 => "Overdrive Dry/Wet",
            2 => "Noise Level",
            3 => "Smoothing",
            _ => "",
        }
        .to_string()
    }

    fn set_parameter(&self, index: i32, val: f32) {
        match index {
            0 => self.overdrive_gain.set(val * MAX_GAIN),
            1 => self.overdrive_wet.set(val),
            2 => self.noise_level.set(val),
            3 => self.smoothing.set(val),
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

impl Plugin for RustVSTDemo {
    fn get_info(&self) -> Info {
        Info {
            name: format!("Rust VST Demo v{version}", version = VERSION).to_string(),
            unique_id: 1690619057,
            midi_inputs: 1,
            inputs: 0,
            outputs: 2,
            parameters: 4,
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
        // TODO: Clean up dead voices
        for event in events.events() {
            match event {
                Event::Midi(ev) => {
                    // See https://www.midi.org/specifications/item/table-1-summary-of-midi-message
                    match ev.data[0] {
                        // Note on
                        144 => {
                            let midfreq: f64 = 440f64;
                            let notenum = ev.data[1];
                            self.voices.push(Voice {
                                note: notenum,
                                state: VoiceState::ATTACK,
                                pitch: (midfreq / 32f64)
                                    * f64::powf(2f64, (notenum - 9) as f64 / 12f64),
                                state_sample_offset: self.sample_offset,
                                ..Voice::default()
                            });
                        }
                        // Note off
                        128 => {
                            let notenum = ev.data[1];
                            for voice in &mut self.voices {
                                if voice.note == notenum {
                                    voice.state = VoiceState::RELEASE;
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

        let overdrive_gain = self.params.overdrive_gain.get();
        let overdrive_wet = self.params.overdrive_wet.get();
        let noise_level = self.params.noise_level.get();

        for voice in &mut self.voices {
            let mut channel_num: u8 = 0;
            for output_channel in output_buffer.into_iter() {
                let mut samplenum = self.sample_offset;
                let accum: &mut f32 = match channel_num {
                    0 => &mut voice.accum_l,
                    _ => &mut voice.accum_r,
                };
                for output_sample in output_channel {
                    let rawval: f64 = voice.pitch * samplenum as f64 / self.sample_rate as f64;
                    let floor: f64 = floor(rawval, 0);
                    let subphase: f64 = rawval - floor;
                    let wave_val: f32 = (subphase * 2f64 - 1f64) as f32;
                    let noise_val: f32 = noise_level * (random::<f32>() * 2f32 - 1f32);
                    let mult: f32 = match voice.state {
                        VoiceState::ATTACK => 1f32,
                        _ => 0f32,
                    };
                    let pre_overdrive_val = wave_val * (1f32 - noise_val) * mult;
                    let overdrive_val: f32 = clamp(pre_overdrive_val * overdrive_gain, -1f32, 1f32);
                    let new_value =
                        pre_overdrive_val * (1f32 - overdrive_wet) + overdrive_val * overdrive_wet;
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
