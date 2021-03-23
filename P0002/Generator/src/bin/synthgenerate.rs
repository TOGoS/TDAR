use oxiri::Iri;
use rio_api::model::{NamedNode, NamedOrBlankNode};
use rio_api::parser::TriplesParser;
use rio_xml::{RdfXmlError, RdfXmlParser};
use std::io;
use std::io::BufReader;
use synthgen2100_p0002_generator::rdf::loader::{RdfProcessor, SgRdfProcessor};

fn main() -> io::Result<()> {
    let mut processor = SgRdfProcessor::new();

    RdfXmlParser::new(
        BufReader::new(std::io::stdin()),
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

    let buildings = processor.done()?;

    for (k, building) in buildings {
        println!("{} = {:#?}", k, building);
    }

    Ok(())
}
