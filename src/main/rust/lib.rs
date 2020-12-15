#[macro_use]
extern crate vst;

use vst::plugin::{Info, Plugin};

#[derive(Default)]
struct RustVSTDemo;

impl Plugin for RustVSTDemo {
    fn get_info(&self) -> Info {
	Info {
	    name: "Rust VST Demo".to_string(),
	    unique_id: 1690619057,
	    ..Default::default()
	}
    }
}

plugin_main!(RustVSTDemo);
