use oxiri::Iri;
use rio_api::model::{NamedNode, NamedOrBlankNode};
use rio_api::parser::TriplesParser;
use rio_xml::{RdfXmlError, RdfXmlParser};
use std::env;
use std::error::Error;
use std::fmt;
use std::fs::File;
use std::io::{self, BufRead, BufReader, Write};
use synthgen2100_p0002_generator::codegen::cpp::{BasicCppWriter, CppWriter};
use synthgen2100_p0002_generator::codegen::json::{BasicJsonWriter, JsonWriter};
use synthgen2100_p0002_generator::codegen::vcv;
use synthgen2100_p0002_generator::rdf::loader::{RdfProcessor, SgBuilding, SgRdfProcessor};

const VERSION_STR: &str = "synthgenerate-0.5.9";

fn io_result<V>(r: Result<V, Box<dyn Error>>) -> io::Result<V> {
    match r {
        Ok(v) => Ok(v),
        Err(e) => Err(std::io::Error::new(
            std::io::ErrorKind::InvalidData,
            format!("{}", e),
        )),
    }
}
macro_rules! invalid_data_error {
    ($string:expr) => (Err(std::io::Error::new(io::ErrorKind::InvalidData, $string.to_string())));
    ($format:expr, $($y:expr),+) => (Err(std::io::Error::new(io::ErrorKind::InvalidData,
                                                             format!($format, $($y),+))));
}

trait ArchiveWriter: Write {
    fn start_header(&mut self) -> io::Result<()>;
    fn start_file(&mut self, filename: &str) -> io::Result<()>;
    fn start_footer(&mut self) -> io::Result<()>;
}

use rand::distributions::Alphanumeric;
use rand::{thread_rng, Rng};

fn random_boundary() -> String {
    thread_rng()
        .sample_iter(&Alphanumeric)
        .take(30)
        .map(char::from)
        .collect()
}

struct AmWriter<'a> {
    output: &'a mut dyn io::Write,
    boundary: String,
}
impl<'a> AmWriter<'a> {
    fn new(output: &'a mut dyn io::Write, boundary: String) -> Self {
        Self {
            output: output,
            boundary: boundary,
        }
    }
}
impl ArchiveWriter for AmWriter<'_> {
    fn start_header(&mut self) -> io::Result<()> {
        self.output
            .write(b"content-type: x-almost-multipart/mixed; boundary=")?;
        self.output.write(self.boundary.as_bytes())?;
        self.output.write(b"\n\n")?;
        Ok(())
    }
    fn start_file(&mut self, filename: &str) -> io::Result<()> {
        self.output.write(b"\n--")?;
        self.output.write(self.boundary.as_bytes())?;
        self.output.write(b"\n")?;
        self.output.write(b"filename: ")?;
        self.output.write(filename.as_bytes())?;
        self.output.write(b"\n\n")?;
        Ok(())
    }
    fn start_footer(&mut self) -> io::Result<()> {
        self.output.write(b"\n--")?;
        self.output.write(self.boundary.as_bytes())?;
        self.output.write(b"--\n\n")?;
        Ok(())
    }
}
impl io::Write for AmWriter<'_> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        self.output.write(buf)
    }
    fn flush(&mut self) -> io::Result<()> {
        self.output.flush()
    }
}

enum TefWriterState {
    Content,
    ContentBeginningOfLine,
}

struct TefWriter<'a> {
    output: &'a mut dyn io::Write,
    state: TefWriterState,
}
impl<'a> TefWriter<'a> {
    fn new(output: &'a mut dyn io::Write) -> Self {
        Self {
            output: output,
            state: TefWriterState::ContentBeginningOfLine,
        }
    }
}
impl ArchiveWriter for TefWriter<'_> {
    fn start_header(&mut self) -> io::Result<()> {
        self.output.write(b"\n")?;
        Ok(())
    }
    fn start_footer(&mut self) -> io::Result<()> {
        self.output.write(b"\n=narration footer\n\n")?;
        Ok(())
    }
    fn start_file(&mut self, filename: &str) -> io::Result<()> {
        self.output.write(b"\n=file ")?;
        self.output.write(filename.as_bytes())?;
        self.output.write(b"\n\n")?;
        Ok(())
    }
}
impl io::Write for TefWriter<'_> {
    fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
        // Need to escape "\n=" as "\n==".
        // Everything else passes through normally.

        // Beginning of block to be straight copied
        let mut source_start = 0;

        for i in 0..buf.len() {
            match self.state {
                TefWriterState::ContentBeginningOfLine => {
                    if buf[i] == b'=' {
                        self.output.write(&buf[source_start..i])?;
                        self.output.write(b"==")?;
                        source_start = i + 1;
                        self.state = TefWriterState::Content;
                    } else if buf[i] == b'\n' {
                        //self.state = TefWriterState::BeginningOfLine;
                    } else {
                        self.state = TefWriterState::Content;
                    }
                }
                TefWriterState::Content => {
                    if buf[i] == b'\n' {
                        self.state = TefWriterState::ContentBeginningOfLine;
                    }
                }
            }
        }
        self.output.write(&buf[source_start..buf.len()])?;
        Ok(buf.len())
    }
    fn flush(&mut self) -> io::Result<()> {
        self.output.flush()
    }
}

#[cfg(test)]
mod test {
    use super::TefWriter;
    use std::io::Write;
    use std::io;
    use std::str::from_utf8;

    #[test]
    fn test_tef_encode_nothing() -> io::Result<()> {
        let mut buffer: Vec<u8> = Vec::new();
        {
            TefWriter::new(&mut buffer);
        }
        assert_eq!(b"", &buffer[..]);
        Ok(())
    }

    #[test]
    fn test_tef_encode_data_with_equal_signs() -> io::Result<()> {
        let mut buffer: Vec<u8> = Vec::new();
        {
            let mut tef_writer = TefWriter::new(&mut buffer);
            tef_writer.write(b"=foo=bar=")?;
        }
        assert_eq!(b"==foo=bar=", &buffer[..]);
        Ok(())
    }

    #[test]
    fn test_tef_encode_more_data_with_equal_signs() -> io::Result<()> {
        let mut buffer: Vec<u8> = Vec::new();
        {
            let mut tef_writer = TefWriter::new(&mut buffer);
            tef_writer.write(b"=foo=bar=\nno equal signs on this line\n=== but several on this one!\n")?;
        }
        let buffer_as_str = from_utf8(&buffer[..]).unwrap();
        assert_eq!("==foo=bar=\nno equal signs on this line\n==== but several on this one!\n", buffer_as_str);
        Ok(())
    }

    #[test]
    fn test_tef_encode_one_more_thing() -> io::Result<()> {
        let mut buffer: Vec<u8> = Vec::new();
        {
            let mut tef_writer = TefWriter::new(&mut buffer);
            tef_writer.write(b"\n\nline 3\n\n=foo=bar=\n\n")?;
        }
        let buffer_as_str = from_utf8(&buffer[..]).unwrap();
        assert_eq!("\n\nline 3\n\n==foo=bar=\n\n", buffer_as_str);
        Ok(())
    }
}

enum Format {
    Tef,
    Am,
}

enum Mode {
    PrintHelp,
    PrintVersion,
    Generate,
}

enum ArgParseState {
    ExePath,
    Option,
    OutFile,
}

#[derive(PartialEq)]
enum OutFileSpec {
    Undefined,
    Stdout,
    File(String)
}
impl OutFileSpec {
    fn parse(spec:&str) -> Self {
        if spec == "-" {
            OutFileSpec::Stdout
        } else {
            OutFileSpec::File(spec.to_string())
        }
    }
}
impl fmt::Display for OutFileSpec {
    fn fmt(&self, formatter: &mut fmt::Formatter<'_>) -> Result<(), std::fmt::Error> {
        formatter.write_str(match self {
            OutFileSpec::Undefined => "(undefined)",
            OutFileSpec::Stdout => "-",
            OutFileSpec::File(path) => path,
        })
    }
}

fn main() -> Result<(), io::Error> {
    let mut processor = Box::new(SgRdfProcessor::new());

    let mut input_files: Vec<String> = vec![];
    let mut debug_triples = false;
    let mut mode = Mode::Generate;
    let mut format = Format::Am;
    let mut output_file : OutFileSpec = OutFileSpec::Undefined;
    let mut arg_parse_state = ArgParseState::ExePath;

    let mut _exe_path = None;
    for arg in env::args() {
        match arg_parse_state {
            ArgParseState::ExePath => {
                _exe_path = Some(arg);
                arg_parse_state = ArgParseState::Option;
            }
            ArgParseState::OutFile => {
                if output_file != OutFileSpec::Undefined {
                    return invalid_data_error!("More than one output file specified: {}, {}", output_file, arg);
                }
                output_file = OutFileSpec::parse(&arg);
                arg_parse_state = ArgParseState::Option;
            }
            ArgParseState::Option => {
                if arg == "--debug-triples" {
                    debug_triples = true;
                } else if arg == "--output-format=tef" {
                    format = Format::Tef;
                } else if arg == "--output-format=am" {
                    format = Format::Am;
                } else if arg == "-o" {
                    arg_parse_state = ArgParseState::OutFile;
                } else if arg == "--help" {
                    mode = Mode::PrintHelp;
                } else if arg == "--version" {
                    mode = Mode::PrintVersion;
                } else if !arg.starts_with("-") {
                    input_files.push(arg.clone());
                } else {
                    return invalid_data_error!("Unrecognized argument: {}", arg);
                }
            }
        }
    }
    match arg_parse_state {
        ArgParseState::OutFile => {
            return invalid_data_error!("-o expects another argument");
        }
        _ => {}
    }

    match mode {
        Mode::PrintHelp => {
            println!("{} usage:", VERSION_STR);
            println!("  synthgenerate --help");
            println!("    ; show this help text");
            println!("  synthgenerate --version");
            println!("    ; show version number");
            println!("  synthgenerate [--output-format={{am|tef}}] <path-to-device-spec>");
            println!("    ; parse a device spec (RDF+XML) and output generated code");
            println!("    ; formats are:");
            println!("    ; - tef :: TOGoS's Entry Format");
            println!("    ; - am :: Almost Multipart (multipart but LF instead of CRLF)");
            return Ok(());
        }
        Mode::PrintVersion => {
            println!("{}", VERSION_STR);
            return Ok(());
        }
        _ => {}
    }

    for file in &input_files {
        let stream: Box<dyn BufRead> = match file.as_str() {
            "-" => Box::new(BufReader::new(std::io::stdin())),
            filename => Box::new(BufReader::new(File::open(filename)?)),
        };

        RdfXmlParser::new(
            stream,
            Some(Iri::parse("file:./EXAMPLE.xml".to_string()).unwrap()),
        )
        .parse_all(&mut |t| -> Result<(), RdfXmlError> {
            let subject_name_string: String;
            let subject_name: &str = match t.subject {
                NamedOrBlankNode::BlankNode(bn) => {
                    subject_name_string = bn.to_string();
                    &subject_name_string
                }
                NamedOrBlankNode::NamedNode(NamedNode { iri }) => iri,
            };

            if debug_triples {
                eprintln!("# Processing triple: {}", t);
                eprintln!("# subject_name = {}", subject_name);
            }

            let pred_iri: &str = t.predicate.iri;

            Ok(io_result(processor.triple(
                &subject_name,
                pred_iri,
                &t.object,
            ))?)
        })?;
    }

    let buildings = io_result(processor.done())?;
    let stdout = io::stdout();

    let mut out_writer : Box<dyn Write> = match output_file {
        OutFileSpec::Undefined|OutFileSpec::Stdout => Box::new(stdout.lock()),
        OutFileSpec::File(path) => {
            Box::new(File::create(path)?)
        }
    };
    let mut writer: Box<dyn ArchiveWriter>;
    match format {
        Format::Tef => {
            writer = Box::new(TefWriter::new(&mut out_writer));
        }
        Format::Am => {
            // TODO: Would be nice if the boundary was a hash of the input
            // so that it's the same every time!
            writer = Box::new(AmWriter::new(&mut out_writer, random_boundary()));
        }
    }

    writer.start_header()?;
    writer.write(format!("Generated by {}\n", VERSION_STR).as_bytes())?;

    let vcv_plugin_generation_opts = vcv::PluginGenerationOptions {
        vcv_major_version: 2,
    };

    for (_k, building) in *buildings {
        if let SgBuilding::VcvPlugin(plugin) = &*building {
            let plugin_cpp = vcv::generate_plugin_cpp(&plugin)?;
            writer.start_file(&format!("vcv-plugins/{}/src/plugin.cpp", plugin.slug))?;
            let mut cpp_writer = BasicCppWriter::new(&mut writer);
            cpp_writer.write_stmt(&*plugin_cpp)?;

            let plugin_json =
                vcv::generate_plugin_json(plugin.clone(), &vcv_plugin_generation_opts)?;
            writer.start_file(&format!("vcv-plugins/{}/plugin.json", plugin.slug))?;
            let mut json_writer = BasicJsonWriter::new(&mut writer);
            plugin_json.emit(&mut json_writer)?;
            json_writer.close_root()?;
        }
    }

    writer.start_footer()?;
    writer.write(b"That was the source code for a VCV Rack 2 plugin.\n")?;
    match format {
        Format::Am => {
            writer.write(b"Extract the above using http://wherever-files.nuke24.net/uri-res/raw/urn:bitprint:4GQT5UKANGMUZCTW364Z6DHL4FY3NDMT.5U4KGAE4QKNQ7ZLFPYIJIY5HMOSHWK5LGURHPXY/AlmostMultipartDecoder.jar\n")?;
        }
        _ => {}
    }

    Ok(())
}
