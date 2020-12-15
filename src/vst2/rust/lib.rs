#[macro_use]
extern crate vst;
extern crate rand;

use rand::random;
use vst::buffer::AudioBuffer;
use vst::plugin::{Category, Info, Plugin};

#[derive(Default)]
struct RustVSTDemo;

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
        let channel_num: i32 = 0;
        for output_channel in output_buffer.into_iter() {
            for output_sample in output_channel {
                *output_sample = (random::<f32>() - 0.5f32) * 2f32;
            }
            channel_num += 1;
        }
    }
}

plugin_main!(RustVSTDemo);
