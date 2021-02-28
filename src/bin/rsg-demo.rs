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
    fn write(&mut self, buf: &[u8]) -> io::Result<()>;
    fn delta_indent(&mut self, delta: i32);
    // Emit a newline and indent to the beginning of the next based on the current indent
    fn endline(&mut self) -> io::Result<()>;
}
impl<'a> CPPWriter for BasicCPPWriter<'a> {
    fn write(&mut self, buf: &[u8]) -> io::Result<()> {
        self.writer.write(buf)?;
        Ok(())
    }
    fn delta_indent(&mut self, delta: i32) {
        self.current_indent = self.current_indent + delta;
    }
    fn endline(&mut self) -> io::Result<()> {
        self.write(b"\n")?;
        Ok(())
    }
}

trait CPPExpression {
    fn emit(&self, stream: &mut dyn CPPWriter) -> io::Result<()>;
}
trait CPPStatement {
    fn emit(&self, stream: &mut dyn CPPWriter) -> io::Result<()>;
}

struct FloatLiteral {
    literal_value: f32,
}
impl CPPExpression for FloatLiteral {
    fn emit(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
        stream.write(format!("{:.2}", self.literal_value).as_bytes())?;
	Ok(())
    }
}

trait CPPClassMember {}

struct CPPClassExtension {
    is_public: bool,
    class_name: String
}

struct CPPClassDef {
    class_name: String,
    parents: Vec<CPPClassExtension>,
    members: Vec<Box<dyn CPPClassMember>>,
}
impl CPPExpression for CPPClassDef {
    fn emit(&self, stream: &mut dyn CPPWriter) -> io::Result<()> {
	stream.write(b"class ");
	stream.write(self.class_name.as_bytes());
	stream.write(b" {");
	stream.delta_indent(1);
	stream.endline();
	stream.delta_indent(-1);
	stream.endline();
	stream.write(b"}");
	Ok(())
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
    let mut cpp_writer = BasicCPPWriter {
        writer: &mut stdout_handle,
        current_indent: 0,
    };

    let some_class = CPPClassDef {
	class_name: "MyClass".to_string(),
	parents: vec![],
	members: vec![],
    };
    
    //let expression = FloatLiteral {
    //    literal_value: 7.5f32,
    //};
    some_class.emit(&mut cpp_writer)?;

    Ok(())
}
