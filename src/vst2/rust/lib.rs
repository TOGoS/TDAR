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

const VERSION: &'static str = "0.0.8";

// DONE (0.0.6): Overdrive clipping
// DONE (0.0.7): Pameterize overdrive
// TODO: Mono - allow more than one key to be pressed without messing things up!
// TODO: Polyphony - an arraay of voices!
// TODO: Alternate shapes
// TODO: start waveform at note_on
// TODO: Non-zero attack/release time

struct Voice {
    /** Sample at which the voice was activated */
    is_on: bool,
    on_sample_offset: usize, // Sample-on time
    pitch: f64,              // In Hz
}

impl Default for Voice {
    fn default() -> Self {
        Self {
            is_on: false,
            on_sample_offset: 0,
            pitch: 400f64,
        }
    }
}

#[derive(Default)]
struct RustVSTDemo {
    sample_rate: f32,
    sample_offset: usize,

    params: Arc<SynthParameters>,

    voice: Voice, // Just one for now!
}

struct SynthParameters {
    noise_level: AtomicFloat,
    overdrive_gain: AtomicFloat,
    overdrive_wet: AtomicFloat,
}

impl Default for SynthParameters {
    fn default() -> Self {
        Self {
            overdrive_gain: AtomicFloat::new(4f32),
            overdrive_wet: AtomicFloat::new(1f32),
            noise_level: AtomicFloat::new(0.25f32),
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
            _ => 0.0,
        }
    }

    fn get_parameter_text(&self, index: i32) -> String {
        match index {
            0 => format!("{:.2}", self.overdrive_gain.get()),
            1 => format!("{:.1}%", self.overdrive_wet.get() * 100.0),
            2 => format!("{:.2}", self.noise_level.get()),
            _ => "".to_string(),
        }
    }

    fn get_parameter_name(&self, index: i32) -> String {
        match index {
            0 => "Overdrive Gain",
            1 => "Overdrive Dry/Wet",
            2 => "Noise Level",
            _ => "",
        }
        .to_string()
    }

    fn set_parameter(&self, index: i32, val: f32) {
        match index {
            0 => self.overdrive_gain.set(val * MAX_GAIN),
            1 => self.overdrive_wet.set(val),
            2 => self.noise_level.set(val),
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
            parameters: 3,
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
        for event in events.events() {
            match event {
                Event::Midi(ev) => {
                    // See https://www.midi.org/specifications/item/table-1-summary-of-midi-message
                    match ev.data[0] {
                        // Note on
                        144 => {
                            self.voice.is_on = true;
                            let notenum = ev.data[1];
                            let midfreq: f64 = 440f64;
                            self.voice.pitch =
                                (midfreq / 32f64) * f64::powf(2f64, (notenum - 9) as f64 / 12f64);
                            self.voice.on_sample_offset = self.sample_offset;
                        }
                        // Note off
                        128 => {
                            self.voice.is_on = false;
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
            let mut samplenum = self.sample_offset;
            for output_sample in output_channel {
                let rawval: f64 = self.voice.pitch * samplenum as f64 / self.sample_rate as f64;
                let floor: f64 = floor(rawval, 0);
                let subphase: f64 = rawval - floor;
                let wave_val: f32 = (subphase * 2f64 - 1f64) as f32;
                let noise_val: f32 =
                    self.params.noise_level.get() * (random::<f32>() * 2f32 - 1f32);
                let mult: f32 = if self.voice.is_on { 1f32 } else { 0f32 };
                let pre_overdrive_val = wave_val * (1f32 - noise_val) * mult;
                let overdrive_gain = self.params.overdrive_gain.get();
                let overdrive_wet = self.params.overdrive_wet.get();
                let overdrive_val: f32 = clamp(pre_overdrive_val * overdrive_gain, -1f32, 1f32);
                *output_sample =
                    pre_overdrive_val * (1f32 - overdrive_wet) + overdrive_val * overdrive_wet;
                samplenum += 1;
            }
        }
        self.sample_offset += buffer.samples();
    }
}

plugin_main!(RustVSTDemo);
