#[macro_use]
extern crate vst;
extern crate math;
extern crate rand;

use math::round::floor;
use rand::random;
use vst::buffer::AudioBuffer;
use vst::plugin::{Category, Info, Plugin};

#[derive(Default)]
struct RustVSTDemo {
    phase: usize,
}

impl Plugin for RustVSTDemo {
    fn get_info(&self) -> Info {
        println!("Getting info for Rust VST Demo");
        Info {
            name: "Rust VST Demo".to_string(),
            unique_id: 1690619057,
            inputs: 0,
            outputs: 2,
            category: Category::Synth,
            ..Default::default()
        }
    }

    fn process(&mut self, buffer: &mut AudioBuffer<f32>) {
        let (_, mut output_buffer) = buffer.split();
        for output_channel in output_buffer.into_iter() {
            let mut samplenum = self.phase;
            for output_sample in output_channel {
                let rawval: f64 = samplenum as f64 / 400f64;
                let floor: f64 = floor(rawval, 0);
                let subphase: f64 = rawval - floor;
                *output_sample = //(random::<f32>() - 0.5f32) * 2f32;
		    (subphase * 2f64 - 1f64) as f32;
                samplenum += 1;
            }
        }
        self.phase += buffer.samples();
    }
}

plugin_main!(RustVSTDemo);
