#[macro_use]
extern crate vst;

use vst::plugin::{Info, Plugin};
use vst::buffer::AudioBuffer;

#[derive(Default)]
struct RustVSTDemo;

impl Plugin for RustVSTDemo {
    fn get_info(&self) -> Info {
	Info {
	    name: "Rust VST Demo".to_string(),
	    unique_id: 1690619057,
	    inputs: 0,
	    outputs: 2,
	    // category: Category::Synth,
	    ..Default::default()
	}
    }

    fn process(&mut self, buffer: &mut AudioBuffer<f32>) {
	let (_, mut output_buffer) = buffer.split();
	for output_channel in output_buffer.into_iter() {
	    for output_sample in output_channel {
		*output_sample = 0f32;
	    }
	}
    }
}

plugin_main!(RustVSTDemo);
