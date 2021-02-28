struct Device {
    title: String,
}

struct Package {
    title: String,
    devices: Vec<Box<Device>>,
}

fn main() {
    let package = Package {
        title: "My first package".to_string(),
        devices: vec![Box::new(Device {
            title: "My first device".to_string(),
        })],
    };

    println!("Hello, world!");
}
