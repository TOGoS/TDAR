#[macro_use]
extern crate vst;
extern crate math;
extern crate rand;

use math::round::floor;
use rand::random;
use vst::api::{Events, Supported};
use vst::buffer::AudioBuffer;
use vst::event::Event;
use vst::plugin::{CanDo, Category, HostCallback, Info, Plugin};

// TODO: Polyphony - an arraay of voices!
// TODO: Alternate shapes
// TODO: start waveform at note_on
// TODO: Non-zero attack/release time
// TODO: Overdrive clipping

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

    overdrive_gain: f32,
    overdrive_wet: f32, // 0=pre-overdrive signal only, 1=only overdrive signal, 0.5=equal mix

    voice: Voice, // Just one for now!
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
            name: "Rust VST Demo v0.0.6".to_string(),
            unique_id: 1690619057,
            midi_inputs: 1,
            inputs: 0,
            outputs: 2,
            category: Category::Synth,
            ..Default::default()
        }
    }

    fn new(hcb: HostCallback) -> Self {
        return Self {
            overdrive_gain: 4f32,
            overdrive_wet: 1f32,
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
                                (midfreq / 32f64) * f64::powf(2f64, ((notenum - 9) as f64 / 12f64));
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
                let waveval: f32 = if self.voice.is_on {
                    (subphase * 2f64 - 1f64) as f32
                } else {
                    0f32
                };
                let overdriveval: f32 = clamp(waveval * self.overdrive_gain, -1f32, 1f32);
                *output_sample =
                    waveval * (1f32 - self.overdrive_wet) + overdriveval * self.overdrive_wet;
                samplenum += 1;
            }
        }
        self.sample_offset += buffer.samples();
    }
}

plugin_main!(RustVSTDemo);
