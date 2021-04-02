use oxiri::Iri;
use rio_api::model::{NamedNode, NamedOrBlankNode};
use rio_api::parser::TriplesParser;
use rio_xml::{RdfXmlError, RdfXmlParser};
use std::env;
use std::error::Error;
use std::fs::File;
use std::io::{self, BufRead, BufReader};
use synthgen2100_p0002_generator::rdf::loader::{RdfProcessor, SgRdfProcessor};

fn io_result<V>(r: Result<V, Box<dyn Error>>) -> io::Result<V> {
    match r {
        Ok(v) => Ok(v),
        Err(e) => Err(std::io::Error::new(
            std::io::ErrorKind::InvalidData,
            format!("{}", e),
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
            }
            input_files.push(arg.clone());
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
            if debug_triples {
                println!("# Processing triple: {}", t);
            }

            let subject_name_string: String;
            let subject_name: &str = match t.subject {
                NamedOrBlankNode::BlankNode(bn) => {
                    subject_name_string = bn.to_string();
                    &subject_name_string
                }
                NamedOrBlankNode::NamedNode(NamedNode { iri }) => iri,
            };
            let pred_iri: &str = t.predicate.iri;

            Ok(io_result(processor.triple(
                &subject_name,
                pred_iri,
                &t.object,
            ))?)
        })?;
    }

    let buildings = io_result(processor.done())?;

    for (k, building) in *buildings {
        //println!("{} = {:#?}", k, building);
    }

    Ok(())
}
