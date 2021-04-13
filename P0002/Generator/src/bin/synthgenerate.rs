use oxiri::Iri;
use rio_api::model::{NamedNode, NamedOrBlankNode};
use rio_api::parser::TriplesParser;
use rio_xml::{RdfXmlError, RdfXmlParser};
use std::env;
use std::error::Error;
use std::fs::File;
use std::io::{self, BufRead, BufReader};
use synthgen2100_p0002_generator::codegen::cpp::{BasicCppWriter, CppWriter};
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

//type Writable = dyn Fn(&mut dyn io::Write) -> io::Result<()>;

fn write_file<Writable>(filename: &str, writable: Writable) -> io::Result<()>
    where Writable: Fn(&mut dyn io::Write) -> io::Result<()>
{
    match filename {
        "-" => {
            let stdout = io::stdout();
            let mut stdout_handle = stdout.lock();
            writable(&mut stdout_handle)
        }
        _ => Err(io::Error::new(
            io::ErrorKind::Other,
            "File writing doesn't work yet",
        )),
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

    for (_k, building) in *buildings {
        if let SgBuilding::VcvPlugin(plugin) = &*building {
            let plugin_cpp = vcv::generate_plugin_cpp(&plugin)?;
            write_file("-", |mut cpp_output| {
                let mut cpp_writer = BasicCppWriter::new(&mut cpp_output);
                cpp_writer.write_stmt(&*plugin_cpp)?;
                Ok(())
            })?;
        }
    }

    Ok(())
}
