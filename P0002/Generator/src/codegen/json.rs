use std::io;

pub trait JsonWriter {
    fn open_object(&mut self) -> io::Result<()>;
    fn close_object(&mut self) -> io::Result<()>;
    fn open_list(&mut self) -> io::Result<()>;
    fn close_list(&mut self) -> io::Result<()>;
    fn emit_key(&mut self, k: &str) -> io::Result<()>;
    fn emit_str(&mut self, v: &str) -> io::Result<()>;
    fn emit_int(&mut self, i: i64) -> io::Result<()>;
    fn emit_num(&mut self, n: f64) -> io::Result<()>;
    fn close_root(&mut self) -> io::Result<()>;

    fn emit_kv_str(&mut self, k: &str, v: &str) -> io::Result<()> {
        self.emit_key(k)?;
        self.emit_str(v)?;
        Ok(())
    }
}

pub trait JsonWritable {
    fn emit(&self, writer: &mut dyn JsonWriter) -> io::Result<()>;
}

fn error<T>(text: String) -> io::Result<T> {
    Err(io::Error::new(io::ErrorKind::Other, text))
}

macro_rules! error {
    ($string:expr) => (error($string.to_string()));
    ($format:expr, $($y:expr),+) => (error(format!($format, $($y),+)));
}

#[derive(Debug)]
enum JsonWriterState {
    PreValue,
    Opened,
    PostValue,
    PreClose,
}
pub struct BasicJsonWriter<'a> {
    writer: &'a mut dyn io::Write,
    state: JsonWriterState,
    indent_level: i32,
}
impl<'a> BasicJsonWriter<'a> {
    pub fn new(writer: &'a mut dyn io::Write) -> Self {
        Self {
            writer: writer,
            state: JsonWriterState::PreValue,
            indent_level: 0,
        }
    }
}
impl BasicJsonWriter<'_> {
    fn emit_raw(&mut self, s: &str) -> io::Result<()> {
        self.writer.write(s.as_bytes())?;
        Ok(())
    }
    fn emit_indent(&mut self) -> io::Result<()> {
        for _i in 0..self.indent_level {
            self.emit_raw("\t")?;
        }
        Ok(())
    }
    fn pre_value(&mut self) -> io::Result<()> {
        match self.state {
            JsonWriterState::Opened => {
                self.emit_raw("\n")?;
                self.emit_indent()?;
            }
            JsonWriterState::PreValue => {}
            JsonWriterState::PostValue => {
                self.emit_raw(",\n")?;
                self.emit_indent()?;
            }
            _ => {
                return error!(
                    "BasicJsonWriter.pre_value is confused to be in state: {:?}",
                    self.state
                )
            }
        }
        self.state = JsonWriterState::PreValue;
        Ok(())
    }

    /// Call after emitting a value
    fn post_value(&mut self) -> io::Result<()> {
        self.state = JsonWriterState::PostValue;
        Ok(())
    }
    fn post_open(&mut self) -> io::Result<()> {
        self.state = JsonWriterState::Opened;
        self.indent_level += 1;
        Ok(())
    }

    /// Call before emitting an array or list closing character
    fn pre_close(&mut self) -> io::Result<()> {
        self.indent_level -= 1;
        match self.state {
            JsonWriterState::PostValue => {
                self.emit_raw("\n")?;
                self.emit_indent()?;
            }
            JsonWriterState::Opened => {}
            _ => {
                return error!(
                    "BasicJsonWriter.pre_close is confused to be in state: {:?}",
                    self.state
                )
            }
        }
        Ok(())
    }

    fn emit_string_raw(&mut self, s: &str) -> io::Result<()> {
        self.emit_raw("\"")?;
        self.emit_raw(
            s.replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\u{8}", "\\b")
                .replace("\u{c}", "\\f")
                .replace("\n", "\\n")
                .replace("\r", "\\r")
                .replace("\t", "\\t")
                .as_str(),
        )?;
        self.emit_raw("\"")?;
        Ok(())
    }
}
impl JsonWriter for BasicJsonWriter<'_> {
    fn open_object(&mut self) -> io::Result<()> {
        self.pre_value()?;
        self.emit_raw("{")?;
        self.post_open()?;
        Ok(())
    }
    fn close_object(&mut self) -> io::Result<()> {
        self.pre_close()?;
        self.emit_raw("}")?;
        self.post_value()?;
        Ok(())
    }
    fn open_list(&mut self) -> io::Result<()> {
        self.pre_value()?;
        self.emit_raw("[")?;
        self.post_open()?;
        Ok(())
    }
    fn close_list(&mut self) -> io::Result<()> {
        self.pre_close()?;
        self.emit_raw("]")?;
        self.post_value()?;
        Ok(())
    }
    fn emit_key(&mut self, key: &str) -> io::Result<()> {
        self.pre_value()?;
        self.emit_string_raw(key)?;
        self.emit_raw(": ")?;
        self.state = JsonWriterState::PreValue;
        Ok(())
    }
    fn emit_str(&mut self, s: &str) -> io::Result<()> {
        self.pre_value()?;
        self.emit_string_raw(s)?;
        self.post_value()?;
        Ok(())
    }
    fn emit_int(&mut self, i: i64) -> io::Result<()> {
        self.pre_value()?;
        self.emit_raw(format!("{}", i).as_str())?;
        self.post_value()?;
        Ok(())
    }
    fn emit_num(&mut self, f: f64) -> io::Result<()> {
        self.pre_value()?;
        self.emit_raw(format!("{:?}", f).as_str())?;
        self.post_value()?;
        Ok(())
    }
    fn close_root(&mut self) -> io::Result<()> {
        match self.state {
            JsonWriterState::PreValue => Ok(()),
            JsonWriterState::PostValue => self.emit_raw("\n"),
            _ => error!(
                "BasicJsonWriter.close_root is confused to be in state: {:?}",
                self.state
            ),
        }
    }
}

#[cfg(test)]
mod test {
    use super::*;
    use std::io::{Cursor, Read, Seek, SeekFrom};

    fn cursor_to_string(mut c: Cursor<Vec<u8>>) -> String {
        c.seek(SeekFrom::Start(0)).unwrap();
        let mut out = String::new();
        c.read_to_string(&mut out).unwrap();
        out
    }

    #[test]
    fn test_write_empty_list() -> io::Result<()> {
        let mut c = Cursor::new(Vec::new());
        let mut writer = BasicJsonWriter::new(&mut c);
        writer.open_list()?;
        writer.close_list()?;
        writer.close_root()?;
        assert_eq!("[]\n", cursor_to_string(c));
        Ok(())
    }

    #[test]
    fn test_write_some_stuff() -> io::Result<()> {
        let mut c = Cursor::new(Vec::new());
        let mut writer = BasicJsonWriter::new(&mut c);
        writer.open_list()?;
        writer.emit_int(42)?;
        writer.emit_num(42.725)?;
        writer.close_list()?;
        writer.close_root()?;
        assert_eq!("[\n\t42,\n\t42.725\n]\n", cursor_to_string(c));
        Ok(())
    }

    #[test]
    fn test_write_some_more_stuff() -> io::Result<()> {
        let mut c = Cursor::new(Vec::new());
        let mut writer = BasicJsonWriter::new(&mut c);
        writer.open_list()?;
        writer.open_object()?;
        writer.close_object()?;
        writer.open_object()?;
        writer.emit_key("foo")?;
        writer.emit_str("bar")?;
        writer.close_object()?;
        writer.close_list()?;
        writer.close_root()?;
        assert_eq!(
            "[\n\t{},\n\t{\n\t\t\"foo\": \"bar\"\n\t}\n]\n",
            cursor_to_string(c)
        );
        Ok(())
    }
}
