struct Device {
    title: String,
}

struct Package {
    title: String,
    devices: Vec<Box<Device>>,
}

use std::io;

struct BasicCPPWriter<'a> {
    writer: &'a mut dyn io::Write,
    current_indent: i32,
}
trait CPPWriter {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize>;
    fn deltaIndent(&mut self, delta: i32);
}
impl <'a> CPPWriter for BasicCPPWriter<'a> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.writer.write(buf)
    }
    fn deltaIndent(&mut self, delta: i32) {
        self.current_indent = self.current_indent + delta;
    }
}

trait CPPExpression {
    fn emit(&self, stream: &mut dyn io::Write) -> io::Result<usize>;
}
trait CPPStatement {
    fn emit(&self, stream: &mut dyn io::Write) -> io::Result<usize>;
}

struct FloatLiteral {
    literal_value: f32,
}
impl CPPExpression for FloatLiteral {
    fn emit(&self, stream: &mut dyn io::Write) -> io::Result<usize> {
        stream.write(format!("{:.2}", self.literal_value).as_bytes())
    }
}

trait CPPClassMember {}

struct CPPClassDef {
    name: String,
    members: Vec<Box<dyn CPPClassMember>>,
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
    let mut cpp_writer = BasicCPPWriter {
	writer: &mut stdout_handle,
	current_indent: 0
    };

    let expression = FloatLiteral {
        literal_value: 7.5f32,
    };
    expression.emit(&mut stdout_handle)?;

    Ok(())
}
