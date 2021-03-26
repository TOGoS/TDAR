use oxiri::Iri;
use rio_api::model::{NamedNode, NamedOrBlankNode};
use rio_api::parser::TriplesParser;
use rio_xml::{RdfXmlError, RdfXmlParser};
use std::env;
use std::fs::File;
use std::io;
use std::io::{BufRead, BufReader};
use synthgen2100_p0002_generator::rdf::loader::{RdfProcessor, SgRdfProcessor};

fn main() -> io::Result<()> {
    let mut processor = Box::new(SgRdfProcessor::new());

    let mut input_files: Vec<String> = vec![];

    let mut exe_path = None;
    for arg in env::args() {
        println!("Arg: {}", arg);
        if exe_path.is_none() {
            exe_path = Some(arg)
        } else {
            input_files.push(arg.clone());
        }
    }

    for file in &input_files {
        let stream: Box<dyn BufRead> = match file.as_str() {
            "-" => Box::new(BufReader::new(std::io::stdin())),
            filename => {
                let file_res = File::open(filename);
                match file_res {
                    Ok(file) => Box::new(BufReader::new(file)),
                    Err(e) => {
                        eprintln!("Failed to open {}", filename);
                        return Err(e);
                    }
                }
            }
        };

        RdfXmlParser::new(
            stream,
            Some(Iri::parse("file:./EXAMPLE.xml".to_string()).unwrap()),
        )
        .parse_all(&mut |t| -> Result<(), RdfXmlError> {
            println!("# Processing triple: {}", t);

            let subject_name_string: String;
            let subject_name: &str = match t.subject {
                NamedOrBlankNode::BlankNode(bn) => {
                    subject_name_string = bn.to_string();
                    &subject_name_string
                }
                NamedOrBlankNode::NamedNode(NamedNode { iri }) => iri,
            };
            let pred_iri: &str = t.predicate.iri;

            match processor.triple(&subject_name, pred_iri, &t.object) {
                Ok(()) => Ok(()),
                Err(err) => Err(RdfXmlError::from(err)),
            }
        })?;
    }

    let buildings = processor.done()?;

    for (k, building) in *buildings {
        println!("{} = {:#?}", k, building);
    }

    Ok(())
}
