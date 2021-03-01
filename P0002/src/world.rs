#[path="./util.rs"]
mod util;

use util::TRef;

pub struct Device {
    pub title: String,
}

pub struct Package {
    pub title: String,
    pub devices: Vec<TRef<Device>>,
}
