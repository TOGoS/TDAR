use crate::codegen::vcv;
use crate::expressionparse::parse_expression_from_string as parse_expr;
use crate::model::device::{DeviceComponent, DevicePrototype};
use crate::model::expression::Expression;
use crate::names;
use crate::util::{GenericResult, TRef};
use rio_api::model::{Literal, NamedNode, Term};
use std::collections::HashMap;
use std::io;
use std::io::ErrorKind;
use std::rc::Rc;

const BOOLEAN_TYPE_IRI: &str = "http://www.w3.org/2001/XMLSchema#boolean";
const COMPONENT_NAME_IRI: &str = "http://ns.nuke24.net/SynthGen2100/Component/name";
const CHANNEL_COUNT_EXPRESSION_IRI: &str =
    "http://ns.nuke24.net/SynthGen2100/Component/channelCountExpression";
const DC_DESCRIPTION_IRI: &str = "http://purl.org/dc/terms/description";
const DEVICE_COMPONENTS_IRI: &str = "http://ns.nuke24.net/SynthGen2100/Device/components";
const FIRST_IRI: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#first";
const IS_POLYPHONIC_IRI: &str = "http://ns.nuke24.net/SynthGen2100/Component/isPolyphonic";
const NIL_IRI: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#nil";
const REST_IRI: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#rest";
const TYPE_IRI: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
const VALUE_EXPRESSION_IRI: &str = "http://ns.nuke24.net/SynthGen2100/Component/valueExpression";

#[derive(Debug)]
enum OutputType {
    InternalBuffer,
    Output,
    Light,
}

fn error<T>(msg: String) -> GenericResult<T> {
    Err(Box::new(io::Error::new(ErrorKind::Other, msg)))
}
macro_rules! error {
    ($string:expr) => (error($string.to_string()));
    ($format:expr, $($y:expr),+) => (error(format!($format, $($y),+)));
}

#[derive(Debug)]
pub enum SgBuilding {
    Literal {
        value: String,
        language: String,
        datatype_iri: String,
    },
    External {
        iri: String,
    },
    Device(TRef<DevicePrototype>),
    Component(TRef<DeviceComponent>),
    VcvPlugin(TRef<vcv::Plugin>),
    VcvModel(TRef<vcv::Model>),
    ListNode {
        first: Rc<SgBuilding>,
        rest: Rc<SgBuilding>,
    },
}
impl SgBuilding {
    fn type_name(&self) -> &'static str {
        match self {
            SgBuilding::Literal { .. } => "Literal",
            SgBuilding::External { .. } => "External",
            SgBuilding::Device(..) => "Device",
            SgBuilding::Component(..) => "Component",
            SgBuilding::ListNode { .. } => "ListNode",
            SgBuilding::VcvPlugin { .. } => "VcvPlugin",
            SgBuilding::VcvModel { .. } => "VcvModel",
        }
    }
    fn value_as_string(&self) -> GenericResult<String> {
        match self {
            SgBuilding::Literal { value, .. } => Ok(value.clone()),
            _ => error(format!(
                "Can't get literal string from a {}",
                self.type_name()
            )),
        }
    }
    fn value_as_bool(&self) -> GenericResult<bool> {
        match self {
            SgBuilding::Literal { value, .. } => {
                if value == "true" || value == "1" {
                    return Ok(true);
                }
                if value == "false" || value == "0" {
                    return Ok(false);
                }
                error(format!(
                    "Literal string \"{}\" cannot be interpreted as a boolean",
                    value
                ))
            }
            _ => error(format!(
                "{} cannot be interpreted as a boolean",
                self.type_name()
            )),
        }
    }
    fn as_expression(&self) -> GenericResult<TRef<Expression>> {
        match self {
            SgBuilding::Literal { value, .. } => parse_expr(value),
            _ => error(format!(
                "{} cannot be interpreted as an expression",
                self.type_name()
            )),
        }
    }
    fn as_vec<T>(&self, map: fn(&Rc<SgBuilding>) -> GenericResult<T>) -> GenericResult<Vec<T>> {
        let mut result: Vec<T> = vec![];
        let mut building = self;
        while match building {
            SgBuilding::ListNode { first, rest } => {
                result.push(map(first)?);
                building = &*rest;
                true
            }
            SgBuilding::External { iri } if iri == &NIL_IRI => false,
            _ => {
                return error(format!(
                    "Got a {} while expecting a list node",
                    building.type_name()
                ));
            }
        } {}
        Ok(result)
    }
}

trait FromRdfBuilder {
    fn set_attr(&mut self, predicate_iri: &str, obj: &Rc<SgBuilding>) -> GenericResult<()>;
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>>;
}

struct DeviceBuilder {
    description: String,
    components: Vec<TRef<DeviceComponent>>,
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
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<SgBuilding>) -> GenericResult<()> {
        match predicate_iri {
            DC_DESCRIPTION_IRI => self.description = object.value_as_string()?,
            DEVICE_COMPONENTS_IRI => {
                self.components = object.as_vec(|buildingrc| match &**buildingrc {
                    SgBuilding::Component(c) => Ok(c.clone()),
                    _ => error(format!(
                        "{} doesn't represent a device component",
                        buildingrc.type_name()
                    )),
                })?
            }
            _ => { /* don't care */ }
        }
        Ok(())
    }
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>> {
        Ok(Rc::new(SgBuilding::Device(TRef::new(DevicePrototype {
            description: self.description.to_string(),
            components: self.components.clone(),
        }))))
    }
}

struct InputBuilder {
    name: Option<String>,
    is_polyphonic: bool,
}
impl InputBuilder {
    fn new() -> Self {
        Self {
            name: None,
            is_polyphonic: false,
        }
    }
}
impl FromRdfBuilder for InputBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<SgBuilding>) -> GenericResult<()> {
        match predicate_iri {
            COMPONENT_NAME_IRI => self.name = Some(object.value_as_string()?),
            IS_POLYPHONIC_IRI => self.is_polyphonic = object.value_as_bool()?,
            _ => { /* Don't care */ }
        }
        Ok(())
    }
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>> {
        Ok(Rc::new(SgBuilding::Component(TRef::new(
            DeviceComponent::Input {
                name: match &self.name {
                    Some(n) => n,
                    None => "",
                }
                .to_string(),
            },
        ))))
    }
}

struct OutputBuilder {
    component_type: OutputType,
    name: String,
    channel_count_expression: Option<TRef<Expression>>,
    value_expression: Option<TRef<Expression>>,
}
impl OutputBuilder {
    fn new(component_type: OutputType) -> Self {
        Self {
            component_type: component_type,
            name: "".to_string(),
            channel_count_expression: None,
            value_expression: None,
        }
    }
}
impl FromRdfBuilder for OutputBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<SgBuilding>) -> GenericResult<()> {
        match predicate_iri {
            COMPONENT_NAME_IRI => self.name = object.value_as_string()?,
            IS_POLYPHONIC_IRI => error(format!("isPolyphonic does not make sense for a {:?} component; set channelCountExpression, instead", self.component_type))?,
            CHANNEL_COUNT_EXPRESSION_IRI => {
                match self.component_type {
                    OutputType::Output | OutputType::InternalBuffer => {
                        self.channel_count_expression = Some(object.as_expression()?);
                    }
                    OutputType::Light => {
                        return error(format!("channelCountExpression does not make sense for a {:?} component", self.component_type));
                    }
                }
            }
            VALUE_EXPRESSION_IRI => self.value_expression = Some(object.as_expression()?),
            _ => { eprintln!("Warning: unrecognizeed attribute for {:?}: {}", self.component_type, predicate_iri); }
        }
        Ok(())
    }
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>> {
        Ok(Rc::new(SgBuilding::Component(TRef::new(
            match self.component_type {
                OutputType::Output => DeviceComponent::Output {
                    name: self.name,
                    channel_count_expression: self.channel_count_expression.unwrap(),
                    value_expression: self.value_expression.unwrap(),
                },
                OutputType::InternalBuffer => DeviceComponent::InternalBuffer {
                    name: self.name,
                    channel_count_expression: self.channel_count_expression.unwrap(),
                    value_expression: self.value_expression.unwrap(),
                },
                OutputType::Light => DeviceComponent::Light {
                    name: self.name,
                    brightness_expression: self.value_expression.unwrap(),
                },
            },
        ))))
    }
}

struct VcvPluginBuilder {
    plugin: vcv::Plugin,
    next_key: u32,
    object_keys: HashMap<String, String>,
}
impl VcvPluginBuilder {
    fn new() -> Self {
        Self {
            plugin: vcv::Plugin {
                slug: "".to_string(),
                devices: HashMap::new(),
                panels: HashMap::new(),
                models: HashMap::new(),
            },
            next_key: 1,
            object_keys: HashMap::new(),
        }
    }
}
impl FromRdfBuilder for VcvPluginBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<SgBuilding>) -> GenericResult<()> {
        todo!()
    }
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>> {
        if self.plugin.slug.is_empty() {
            return error!("Plugin has no slug");
        }
        Ok(Rc::new(SgBuilding::VcvPlugin(TRef::new(self.plugin))))
    }
}

struct ListBuilder {
    first: Option<Rc<SgBuilding>>,
    rest: Option<Rc<SgBuilding>>,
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
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<SgBuilding>) -> GenericResult<()> {
        match predicate_iri {
            FIRST_IRI => self.first = Some(object.clone()),
            REST_IRI => self.rest = Some(object.clone()),
            _ => { /* don't care */ }
        }
        Ok(())
    }
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>> {
        Ok(Rc::new(SgBuilding::ListNode {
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

fn new_builder_for_type(type_ref: &str) -> GenericResult<Box<dyn FromRdfBuilder>> {
    match type_ref {
        names::DEVICE => Ok(Box::new(DeviceBuilder::new())),
        names::INPUT_COMPONENT => Ok(Box::new(InputBuilder::new())),
        names::INTERNAL_BUFFER_COMPONENT => {
            Ok(Box::new(OutputBuilder::new(OutputType::InternalBuffer)))
        }
        names::OUTPUT_COMPONENT => Ok(Box::new(OutputBuilder::new(OutputType::Output))),
        names::LIGHT_COMPONENT => Ok(Box::new(OutputBuilder::new(OutputType::Light))),
        names::VCV_PLUGIN => Ok(Box::new(VcvPluginBuilder::new())),
        _ => error(format!(
            "Don't know how to create builder for type: {}",
            type_ref
        )),
    }
}

pub trait RdfProcessor<R> {
    fn triple(&mut self, subject_name: &str, pred_iri: &str, object: &Term) -> GenericResult<()>;
    fn done(self: Box<Self>) -> GenericResult<R>;
}

pub struct SgRdfProcessor {
    builders: HashMap<String, Box<dyn FromRdfBuilder>>,
    buildings: Box<HashMap<String, Rc<SgBuilding>>>,
}
impl SgRdfProcessor {
    pub fn new() -> Self {
        Self {
            builders: HashMap::new(),
            buildings: Box::new(HashMap::new()),
        }
    }
}
impl RdfProcessor<Box<HashMap<String, Rc<SgBuilding>>>> for SgRdfProcessor {
    fn triple(&mut self, subject_name: &str, pred_iri: &str, object: &Term) -> GenericResult<()> {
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
            Term::Literal(Literal::Simple { value }) => Rc::new(SgBuilding::Literal {
                value: value.to_string(),
                language: "".to_string(),
                datatype_iri: "".to_string(),
            }),
            Term::Literal(Literal::LanguageTaggedString { value, language }) => {
                Rc::new(SgBuilding::Literal {
                    value: value.to_string(),
                    language: language.to_string(),
                    datatype_iri: "".to_string(),
                })
            }
            Term::Literal(Literal::Typed { value, datatype }) => Rc::new(SgBuilding::Literal {
                value: value.to_string(),
                language: "".to_string(),
                datatype_iri: datatype.iri.to_string(),
            }),
            Term::NamedNode(NamedNode { iri }) => {
                // Well, might not be external?
                Rc::new(SgBuilding::External {
                    iri: iri.to_string(),
                })
            }
            Term::BlankNode(bn) => {
                let idish = bn.to_string();
                if self.buildings.contains_key(&idish) {
                    self.buildings.get(&idish).unwrap().clone()
                } else if self.builders.contains_key(&idish) {
                    let builder: Box<dyn FromRdfBuilder> = self.builders.remove(&idish).unwrap();
                    let building = builder.to_object()?;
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
    fn done(mut self: Box<Self>) -> GenericResult<Box<HashMap<String, Rc<SgBuilding>>>> {
        for (k, builder) in self.builders.into_iter() {
            assert!(!self.buildings.contains_key(&k));
            self.buildings.insert(k.clone(), builder.to_object()?);
        }
        Ok(self.buildings)
    }
}
