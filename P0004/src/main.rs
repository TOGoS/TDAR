use oxiri::Iri;
use rio_api::model::{Literal, NamedNode, Term};
use rio_api::parser::TriplesParser;
use rio_xml::{RdfXmlError, RdfXmlParser};
use std::collections::HashMap;
use std::fs::File;
use std::io;
use std::io::BufReader;
use std::io::{Error, ErrorKind};
use std::rc::Rc;
use std::fmt::{self, Display};

const FIRST_IRI: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#first";
const REST_IRI: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#rest";
const TYPE_IRI: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const COMPONENT_NAME_IRI: &str = "http://ns.nuke24.net/SynthGen2100/Component/name";

pub enum Component {
    Input { name: String },
}
pub struct Device {
    pub description: String,
    pub components: Vec<Rc<Component>>,
}

////

enum Building {
    Literal {
        value: String,
        language: String,
        datatype_iri: String,
    },
    External {
        iri: String,
    },
    Device(Rc<Device>),
    Component(Rc<Component>),
    ListNode {
        first: Rc<Building>,
        rest: Rc<Building>,
    },
}
impl Display for Building {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Building::Literal { value, .. } => write!(f, "\"{}\"", value),
            Building::External { iri } => write!(f, "<{}>", iri),
            Building::Device(..) => write!(f, "Device {{ ... }}"),
            Building::Component(..) => write!(f, "Component {{ ... }}"),
            Building::ListNode { first, rest } => write!(f, "ListNode ( {}, {} )", *first, *rest),
        }
    }
}

trait FromRdfBuilder {
    fn set_attr(&mut self, predicate_iri: &str, obj: &Rc<Building>);
    fn to_object(&mut self) -> io::Result<Rc<Building>>;
}

struct DeviceBuilder {
    device: Device
}
impl DeviceBuilder {
    fn new() -> Self {
	Self {
	    device: Device {
		description: "".to_string(),
		components: Vec::new()
	    }
	}
    }
}
impl FromRdfBuilder for DeviceBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<Building>) {
	// TODO
    }
    fn to_object(&mut self) -> io::Result<Rc<Building>> {
        Ok(Rc::new(Building::Device(Rc::new(Device {
	    description: "A device".to_string(), // TODO: Parse it
	    components: self.device.components.clone()
        }))))
    }
}

struct InputBuilder {
    name: Option<String>
}
impl InputBuilder {
    fn new() -> Self {
	Self {
	    name: None
	}
    }
}
impl FromRdfBuilder for InputBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<Building>) {
	/*match predicate_iri {
	    COMPONENT_NAME_IRI => self.name = Some()
	}*/
    }
    fn to_object(&mut self) -> io::Result<Rc<Building>> {
        Ok(Rc::new(Building::Component(Rc::new(Component::Input {
            name: "Hello!".to_string(), // TODO: Parse it
        }))))
    }
}

struct ListBuilder {
    first: Option<Rc<Building>>,
    rest: Option<Rc<Building>>,
}
impl ListBuilder {
    fn new() -> Self {
        Self {
            first: None,
            rest: None,
        }
    }
}
impl FromRdfBuilder for ListBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<Building>) {
        match predicate_iri {
            FIRST_IRI => self.first = Some(object.clone()),
            REST_IRI => self.rest = Some(object.clone()),
            _ => { /* don't care */ }
        }
    }
    fn to_object(&mut self) -> io::Result<Rc<Building>> {
        Ok(Rc::new(Building::ListNode {
            first: match &self.first {
                Some(r) => r.clone(),
                None => {
                    return error("List lacks first".to_string());
                }
            },
            rest: match &self.rest {
                Some(r) => r.clone(),
                None => {
                    return error("List lacks rest".to_string());
                }
            },
        }))
    }
}

fn error<T>(msg: String) -> io::Result<T> {
    Err(Error::new(ErrorKind::Other, msg))
}

fn new_builder_for_type(type_ref: &str) -> io::Result<Box<dyn FromRdfBuilder>> {
    match type_ref {
        "http://ns.nuke24.net/SynthGen2100/Device" => Ok(Box::new(DeviceBuilder::new())),
        "http://ns.nuke24.net/SynthGen2100/Component/Input" => Ok(Box::new(InputBuilder::new())),
        _ => error(format!(
            "Don't know how to create builder for type: {}",
            type_ref
        )),
    }
}

fn parse_error(message: &str) -> Result<(), RdfXmlError> {
    Err(RdfXmlError::from(Error::new(ErrorKind::Other, message)))
}

fn parse_error2(prefix: &str, param1: &str) -> Result<(), RdfXmlError> {
    parse_error(&format!("{}: {}", prefix, param1))
}

fn main() -> io::Result<()> {
    let mut builders = HashMap::<String, Box<dyn FromRdfBuilder>>::new();
    let mut buildings = HashMap::<String, Rc<Building>>::new();

    RdfXmlParser::new(
        BufReader::new(File::open("EXAMPLE.xml")?),
        Some(Iri::parse("file:./EXAMPLE.xml".to_string()).unwrap()),
    )
    .parse_all(&mut |t| -> Result<(), RdfXmlError> {
        println!("# Processing triple: {}", t);

        let subject_name = t.subject.to_string();
        let pred_iri = t.predicate.iri;

        if buildings.contains_key(&subject_name) {
            return parse_error(&format!("Oh no, {} has already been built", &subject_name));
        }

        if pred_iri == TYPE_IRI {
            if builders.contains_key(&subject_name) {
                return parse_error2(
                    "Object already defined, but got a type for it",
                    &subject_name,
                );
            }
            if let Term::NamedNode(NamedNode { iri: type_iri }) = t.object {
                builders.insert(subject_name.clone(), new_builder_for_type(type_iri)?);
            } else {
		return parse_error2("type object was not a NamedNode", &t.object.to_string());
	    }
        } else if pred_iri == FIRST_IRI {
            builders.insert(subject_name.clone(), Box::new(ListBuilder::new()));
            // It's a dang list
        }

        let object_building = match t.object {
            Term::Literal(Literal::Simple { value }) => Rc::new(Building::Literal {
                value: value.to_string(),
                language: "".to_string(),
                datatype_iri: "".to_string(),
            }),
            Term::Literal(Literal::LanguageTaggedString { value, language }) => {
                Rc::new(Building::Literal {
                    value: value.to_string(),
                    language: language.to_string(),
                    datatype_iri: "".to_string(),
                })
            }
            Term::Literal(Literal::Typed { value, datatype }) => Rc::new(Building::Literal {
                value: value.to_string(),
                language: "".to_string(),
                datatype_iri: datatype.iri.to_string(),
            }),
            Term::NamedNode(NamedNode { iri }) => {
                // Well, might not be external?
                Rc::new(Building::External {
                    iri: iri.to_string(),
                })
            }
            Term::BlankNode(bn) => {
                let idish = bn.to_string();
                if buildings.contains_key(&idish) {
                    buildings.get(&idish).unwrap().clone()
                } else if builders.contains_key(&idish) {
                    let building = builders.get_mut(&idish).unwrap().to_object()?;
                    buildings.insert(idish, building.clone());
                    building
                } else {
                    return parse_error(&format!("Object '{}' not defined before use", &idish));
                }
            }
            _ => {
                return parse_error(&format!("{} not handled as object", t.object.to_string()));
            }
        };

        match builders.get_mut(&subject_name) {
            Some(builder) => {
                builder.set_attr(&pred_iri, &object_building);
            }
            None => {
                return parse_error(&format!("Somehow there was no builder"));
            }
        }

        Ok(()) as Result<(), RdfXmlError>
    })?;

    for (k, builder) in &mut builders {
	if !buildings.contains_key(k) {
	    buildings.insert(k.clone(), builder.to_object()?);
	}
    }


    for (k, building) in &buildings {
        println!("# {} is {}", k, building);
    }

    Ok(())
}
