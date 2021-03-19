use oxiri::Iri;
use rio_api::model::{Literal, NamedNode, NamedOrBlankNode, Term};
use rio_api::parser::TriplesParser;
use rio_xml::{RdfXmlError, RdfXmlParser};
use std::collections::HashMap;
use std::fs::File;
use std::io;
use std::io::BufReader;
use std::io::{Error, ErrorKind};
use std::rc::Rc;

const DC_DESCRIPTION_IRI: &str = "http://purl.org/dc/terms/description";
const FIRST_IRI: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#first";
const REST_IRI: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#rest";
const TYPE_IRI: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const COMPONENT_NAME_IRI: &str = "http://ns.nuke24.net/SynthGen2100/Component/name";
const NIL_IRI: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#nil";
const DEVICE_COMPONENTS_IRI: &str = "http://ns.nuke24.net/SynthGen2100/Device/components";


//// Model

#[derive(Debug)]
pub enum Component {
    Input { name: String },
}
#[derive(Debug)]
pub struct Device {
    pub description: String,
    pub components: Vec<Rc<Component>>,
}

////

#[derive(Debug)]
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
impl Building {
    fn type_name(&self) -> &'static str {
        match self {
            Building::Literal { .. } => "Literal",
            Building::External { .. } => "External",
            Building::Device(..) => "Device",
            Building::Component(..) => "Component",
            Building::ListNode { .. } => "ListNode",
        }
    }
    fn as_literal_string(&self) -> io::Result<String> {
        match self {
            Building::Literal { value, .. } => Ok(value.clone()),
            _ => error(format!(
                "Can't get literal string from a {}",
                self.type_name()
            )),
        }
    }
    fn as_vec<T>(&self, map: fn(&Rc<Building>) -> io::Result<T>) -> io::Result<Vec<T>> {
        let mut result:Vec<T> = vec![];
        let mut building = self;
        while match building {
            Building::ListNode { first, rest } => {
                result.push(map(first)?);
                building = &*rest;
                true
            }
            Building::External { iri } if iri == &NIL_IRI => false,
            _ => {
                return error(format!("Got a {} while expecting a list node", building.type_name()));
            }
        } { }
        Ok(result)
    }
}

trait FromRdfBuilder {
    fn set_attr(&mut self, predicate_iri: &str, obj: &Rc<Building>) -> io::Result<()>;
    fn to_object(&mut self) -> io::Result<Rc<Building>>;
}

struct DeviceBuilder {
    description: String,
    components: Vec<Rc<Component>>,
}
impl DeviceBuilder {
    fn new() -> Self {
        Self {
            description: "".to_string(),
            components: Vec::new(),
        }
    }
}
impl FromRdfBuilder for DeviceBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<Building>) -> io::Result<()> {
        match predicate_iri {
            DC_DESCRIPTION_IRI => {
                self.description = object.as_literal_string()?
            }
            DEVICE_COMPONENTS_IRI => {
                self.components = object.as_vec(|buildingrc| match &**buildingrc {
                    Building::Component(c) => Ok(c.clone()),
                    _ => error(format!("{} doesn't represent a device component", buildingrc.type_name()))
                })?
            }
            _ => { /* don't care */ }
        }
        Ok(())
    }
    fn to_object(&mut self) -> io::Result<Rc<Building>> {
        Ok(Rc::new(Building::Device(Rc::new(Device {
            description: "A device".to_string(), // TODO: Parse it
            components: self.components.clone(),
        }))))
    }
}

struct InputBuilder {
    name: Option<String>,
}
impl InputBuilder {
    fn new() -> Self {
        Self { name: None }
    }
}

impl FromRdfBuilder for InputBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<Building>) -> io::Result<()> {
        match predicate_iri {
            COMPONENT_NAME_IRI => self.name = Some(object.as_literal_string()?),
            _ => { /* Don't care */ }
        }
        Ok(())
    }
    fn to_object(&mut self) -> io::Result<Rc<Building>> {
        Ok(Rc::new(Building::Component(Rc::new(Component::Input {
            name: match &self.name {
                Some(n) => n,
                None => "",
            }
            .to_string(),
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
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<Building>) -> io::Result<()> {
        match predicate_iri {
            FIRST_IRI => self.first = Some(object.clone()),
            REST_IRI => self.rest = Some(object.clone()),
            _ => { /* don't care */ }
        }
        Ok(())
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

trait RdfProcessor<'a, R> {
    fn triple(&mut self, subject_name: &str, pred_iri: &str, object: &Term) -> io::Result<()>;
    fn done(&'a mut self) -> io::Result<R>;
}

struct AnRdfProcessor {
    builders: HashMap<String, Box<dyn FromRdfBuilder>>,
    buildings: HashMap<String, Rc<Building>>,
}
impl AnRdfProcessor {
    fn new() -> Self {
        Self {
            builders: HashMap::new(),
            buildings: HashMap::new(),
        }
    }
}
impl<'a> RdfProcessor<'a, &'a HashMap<String, Rc<Building>>> for AnRdfProcessor {
    fn triple(&mut self, subject_name: &str, pred_iri: &str, object: &Term) -> io::Result<()> {
        // Current implementation assumes objects are fully-defined
        // before being referenced by other objects,
        // but this code could be adapted to put off construction
        // until 'done()' and then construct in order of depenedee count.
        // Still, no circular references can be allowed.

        if self.buildings.contains_key(subject_name) {
            return error(format!("Oh no, {} has already been built", &subject_name));
        }

        if pred_iri == TYPE_IRI {
            if self.builders.contains_key(subject_name) {
                return error(format!(
                    "Object '{}' already defined, but got a type for it",
                    subject_name,
                ));
            }
            if let Term::NamedNode(NamedNode { iri: type_iri }) = object {
                self.builders
                    .insert(subject_name.to_string(), new_builder_for_type(type_iri)?);
            } else {
                return error(format!(
                    "Type object '{}' was not a NamedNode",
                    &object.to_string()
                ));
            }
        } else if pred_iri == FIRST_IRI {
            self.builders
                .insert(subject_name.to_string(), Box::new(ListBuilder::new()));
            // It's a dang list
        }

        let object_building = match object {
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
                if self.buildings.contains_key(&idish) {
                    self.buildings.get(&idish).unwrap().clone()
                } else if self.builders.contains_key(&idish) {
                    let building = self.builders.get_mut(&idish).unwrap().to_object()?;
                    self.buildings.insert(idish, building.clone());
                    building
                } else {
                    return error(format!("Object '{}' not defined before use", &idish));
                }
            }
        };

        match self.builders.get_mut(subject_name) {
            Some(builder) => builder.set_attr(&pred_iri, &object_building),
            None => error(format!("Somehow there was no builder")),
        }
    }
    fn done(&'a mut self) -> io::Result<&'a HashMap<String, Rc<Building>>> {
        for (k, builder) in &mut self.builders {
            if !self.buildings.contains_key(k) {
                self.buildings.insert(k.clone(), builder.to_object()?);
            }
        }
        Ok(&self.buildings)
    }
}

fn main() -> io::Result<()> {
    let mut processor = AnRdfProcessor::new();

    RdfXmlParser::new(
        BufReader::new(File::open("EXAMPLE.xml")?),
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
