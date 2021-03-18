use oxiri::Iri;
use rio_api::model::NamedNode;
use rio_api::parser::TriplesParser;
use rio_xml::{RdfXmlError, RdfXmlParser};
use std::fs::File;
use std::io;
use std::io::BufReader;

fn main() -> io::Result<()> {
    let rdf_type = NamedNode {
        iri: "http://www.w3.org/1999/02/22-rdf-syntax-ns#type",
    };
    let mut count = 0;
    RdfXmlParser::new(
        BufReader::new(File::open(
            "../P0001/src/example-devices/rdf/MyFirstDevice.xml",
        )?),
        Some(
            Iri::parse("file:../P0001/src/example-devices/rdf/MyFirstDevice.xml".to_owned())
                .unwrap(),
        ),
    )
    .parse_all(&mut |t| {
        println!("{}", t);
        Ok(()) as Result<(), RdfXmlError>
    })?;

    Ok(())
}
