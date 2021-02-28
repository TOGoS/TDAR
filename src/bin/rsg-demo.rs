struct Device {
    title: String,
}

struct Package {
    title: String,
    devices: Vec<Box<Device>>,
}

use std::io;

trait CPPExpression {
    fn emit_cpp(&self, stream: &mut dyn io::Write) -> io::Result<usize>;
}

struct FloatLiteral {
    literal_value: f32,
}
impl CPPExpression for FloatLiteral {
    fn emit_cpp(&self, stream: &mut dyn io::Write) -> io::Result<usize> {
        stream.write(format!("{:.2}", self.literal_value).as_bytes())
    }
}

fn main() -> io::Result<()> {
    let package = Package {
        title: "My first package".to_string(),
        devices: vec![Box::new(Device {
            title: "My first device".to_string(),
        })],
    };

    let stdout = io::stdout();
    let mut stdout_handle = stdout.lock();

    let expression = FloatLiteral {
        literal_value: 7.5f32,
    };
    expression.emit_cpp(&mut stdout_handle)?;

    println!("Hello, world!");

    Ok(())
}
