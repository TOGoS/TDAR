use oxiri::Iri;
use rio_api::model::{NamedNode, NamedOrBlankNode};
use rio_api::parser::TriplesParser;
use rio_xml::{RdfXmlError, RdfXmlParser};
use std::env;
use std::error::Error;
use std::fs::File;
use std::io::{self, BufRead, BufReader, Write};
use synthgen2100_p0002_generator::codegen::cpp::{BasicCppWriter, CppWriter};
use synthgen2100_p0002_generator::codegen::json::{BasicJsonWriter, JsonWriter};
use synthgen2100_p0002_generator::codegen::vcv;
use synthgen2100_p0002_generator::rdf::loader::{RdfProcessor, SgBuilding, SgRdfProcessor};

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
    fn write_header(&mut self) -> io::Result<()> {
        self.output
            .write(b"content-type: x-almost-multipart/mixed; boundary=")?;
        self.output.write(self.boundary.as_bytes())?;
        self.output.write(b"\n\n")?;
        Ok(())
    }
    fn new_file(&mut self, filename: &str) -> io::Result<()> {
        self.output.write(b"\n--")?;
        self.output.write(self.boundary.as_bytes())?;
        self.output.write(b"\n")?;
        self.output.write(b"filename: ")?;
        self.output.write(filename.as_bytes())?;
        self.output.write(b"\n\n")?;
        Ok(())
    }
    fn write_footer(&mut self) -> io::Result<()> {
        self.output.write(b"\n--")?;
        self.output.write(self.boundary.as_bytes())?;
        self.output.write(b"--\n")?;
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

fn main() -> Result<(), io::Error> {
    let mut processor = Box::new(SgRdfProcessor::new());

    let mut input_files: Vec<String> = vec![];
    let mut debug_triples = false;

    let mut exe_path = None;
    for arg in env::args() {
        if exe_path.is_none() {
            exe_path = Some(arg)
        } else {
            if arg == "--debug-triples" {
                debug_triples = true;
            } else if !arg.starts_with("-") {
                input_files.push(arg.clone());
            } else {
                return invalid_data_error!("Unrecognized argument: {}", arg);
            }
        }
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
    let mut stdout_handle = stdout.lock();
    // TODO: Would be nice if the boundary was a hash of the input
    // so that it's the same every time!
    let mut amwriter = AmWriter::new(&mut stdout_handle, random_boundary());
    amwriter.write_header()?;

    let vcv_plugin_generation_opts = vcv::PluginGenerationOptions {
        vcv_major_version: 2,
    };

    for (_k, building) in *buildings {
        if let SgBuilding::VcvPlugin(plugin) = &*building {
            let plugin_cpp = vcv::generate_plugin_cpp(&plugin)?;
            amwriter.new_file(&format!("vcv-plugins/{}/src/plugin.cpp", plugin.slug))?;
            let mut cpp_writer = BasicCppWriter::new(&mut amwriter);
            cpp_writer.write_stmt(&*plugin_cpp)?;

            let plugin_json =
                vcv::generate_plugin_json(plugin.clone(), &vcv_plugin_generation_opts)?;
            amwriter.new_file(&format!("vcv-plugins/{}/plugin.json", plugin.slug))?;
            let mut json_writer = BasicJsonWriter::new(&mut amwriter);
            plugin_json.emit(&mut json_writer)?;
            json_writer.close_root()?;
        }
    }

    amwriter.write_footer()?;
    amwriter.write(b"\n")?;
    amwriter.write(b"That was the source code for a VCV plugin.\n")?;
    amwriter.write(b"Extract the above using http://wherever-files.nuke24.net/uri-res/raw/urn:bitprint:4GQT5UKANGMUZCTW364Z6DHL4FY3NDMT.5U4KGAE4QKNQ7ZLFPYIJIY5HMOSHWK5LGURHPXY/AlmostMultipartDecoder.jar\n")?;

    Ok(())
}
