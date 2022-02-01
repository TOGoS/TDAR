use crate::codegen::vcv;
use crate::expressionparse::parse_expression_from_string as parse_expr;
use crate::model::device::{DeviceComponent, DevicePrototype, SignalType};
use crate::model::expression::Expression;
use crate::model::widget::{PlacedWidget, SurfaceTexture, Widget, WidgetBounds, WidgetPosition};
use crate::names;
use crate::util::{GenericResult, TRef};
use regex::Regex;
use rio_api::model::{Literal, NamedNode, Term};
use std::collections::HashMap;
use std::io;
use std::io::ErrorKind;
use std::rc::Rc;

#[derive(Debug)]
enum OutputType {
    Buffer,
    Output,
    Indicator,
}

fn error<T>(msg: String) -> GenericResult<T> {
    Err(Box::new(io::Error::new(ErrorKind::Other, msg)))
}
macro_rules! error {
    ($string:expr) => (error($string.to_string()));
    ($format:expr, $($y:expr),+) => (error(format!($format, $($y),+)));
}
macro_rules! unsupported_predicate_error {
    ($predicate_iri:expr, $type_name:expr) => {
        error!(
            "Predicate {} not supported for type {}",
            $predicate_iri, $type_name
        )
    };
}
fn unhandled_predicate(predicate_iri: &str, class_name: &str) -> GenericResult<()> {
    match predicate_iri {
        names::DC_TITLE | names::DC_DESCRIPTION => Ok(()),
        names::RDF_TYPE => Ok(()),
        _ => return unsupported_predicate_error!(predicate_iri, class_name),
    }
}
macro_rules! unhandled_predicate {
    ($predicate_iri:expr) => {
        unhandled_predicate($predicate_iri, std::any::type_name::<Self>())
    };
}

macro_rules! soft_todo {
    ($text:expr) => {
        eprintln!("todo: {}", $text)
    };
}

lazy_static! {
    static ref RGB_REGEX: Regex = Regex::new(r"(?x) (?i) ^ \# ([0-9a-f]{6}) $").unwrap();
}

fn parse_argb(colorstr: &str) -> GenericResult<u32> {
    if let Some(caps) = RGB_REGEX.captures(colorstr) {
        // asdasd
        let cap1 = caps.get(1);
        if let None = cap1 {
            return error!("Somehow color string \"{}\" matched, but didn't capture by RGB regex {:?}; captures: {:?}", colorstr, RGB_REGEX.as_str(), caps);
        }
        let rrggbb = cap1.unwrap().as_str().chars().collect::<Vec<char>>();
        return Ok(0xFF000000
            | (rrggbb[0].to_digit(16).unwrap() << 20)
            | (rrggbb[1].to_digit(16).unwrap() << 16)
            | (rrggbb[2].to_digit(16).unwrap() << 12)
            | (rrggbb[3].to_digit(16).unwrap() << 8)
            | (rrggbb[4].to_digit(16).unwrap() << 4)
            | (rrggbb[5].to_digit(16).unwrap() << 0));
    } else {
        return error!("Failed to parse {} as RGB string", colorstr);
    }
}

#[derive(Debug)]
enum WidgetRole {
    Input,
    Output,
    Parameter,
    Indicator,
    Decoration,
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
    Widget {
        widget: TRef<Widget>,
        position: WidgetPosition,
    },
    Component(TRef<DeviceComponent>),
    VcvPlugin(TRef<vcv::Plugin>),
    VcvModel {
        slug: String,
        title: Option<String>,
        description: Option<String>,
        device: TRef<DevicePrototype>,
        panel: TRef<Widget>,
    },
    ListNode {
        first: Rc<SgBuilding>,
        rest: Rc<SgBuilding>,
    },
}
lazy_static! {
    static ref DEMO_DEVICE: TRef<DevicePrototype> =
        crate::codegen::vcv::demoplugin::make_test_device();
    static ref DEMO_PANEL: TRef<Widget> = crate::codegen::vcv::demoplugin::make_test_device_panel();
}
impl SgBuilding {
    fn type_name(&self) -> &'static str {
        match self {
            SgBuilding::Literal { .. } => "Literal",
            SgBuilding::External { .. } => "External",
            SgBuilding::Device(..) => "Device",
            SgBuilding::Widget { .. } => "Widget",
            SgBuilding::Component(..) => "Component",
            SgBuilding::ListNode { .. } => "ListNode",
            SgBuilding::VcvPlugin { .. } => "VcvPlugin",
            SgBuilding::VcvModel { .. } => "VcvModel",
        }
    }
    fn to_string(&self) -> GenericResult<String> {
        match self {
            SgBuilding::Literal { value, .. } => Ok(value.clone()),
            _ => error(format!(
                "Can't get literal string from a {}",
                self.type_name()
            )),
        }
    }
    fn to_number(&self) -> GenericResult<f64> {
        match self {
            SgBuilding::Literal { value, .. } => Ok(value.parse()?),
            _ => error(format!(
                "Can't get literal number from a {}",
                self.type_name()
            )),
        }
    }
    fn to_bool(&self) -> GenericResult<bool> {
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
    fn to_expression(&self) -> GenericResult<TRef<Expression>> {
        match self {
            SgBuilding::Literal { value, .. } => parse_expr(value),
            _ => error!(
                "{} cannot be interpreted as an expression",
                self.type_name()
            ),
        }
    }
    fn to_signal_type(&self) -> GenericResult<SignalType> {
        match self {
            SgBuilding::External { iri } => match iri.as_str() {
                names::ST_UNITLESS => Ok(SignalType::Unitless),
                names::ST_UNIT_PER_OCTAVE => Ok(SignalType::UnitPerOctave),
                names::ST_UNIT_UNIPOLAR_CV => Ok(SignalType::UnitUnipolarCv),
                names::ST_UNIT_BIPOLAR_CV => Ok(SignalType::UnitBipolarCv),
                names::ST_AUDIO_OR_BIPOLAR_CV => Ok(SignalType::AudioOrBipolarCv),
                _ => error!("Unknown signal type: {}", iri),
            },
            _ => error!(
                "{} cannot be interpreted as a signal type",
                self.type_name()
            ),
        }
    }
    fn to_surface_texture(&self) -> GenericResult<TRef<SurfaceTexture>> {
        match self {
            SgBuilding::Literal { value, .. } => Ok(TRef::new(SurfaceTexture::BasicColor {
                argb_color: parse_argb(value)?,
            })),
            _ => error!(
                "Don't know how to interpret {} as color or surface texture",
                self.type_name()
            ),
        }
    }
    fn to_device(&self) -> GenericResult<TRef<DevicePrototype>> {
        match self {
            SgBuilding::External { iri } => match iri.as_str() {
                "sg:demo-device" => Ok(DEMO_DEVICE.clone()),
                _ => error!("Unknown external device: {}", iri),
            },
            SgBuilding::Device(device) => Ok(device.clone()),
            _ => error!("{} cannot be interpreted as a device", self.type_name()),
        }
    }
    fn to_widget_role(&self) -> GenericResult<WidgetRole> {
        match self {
            SgBuilding::Literal { value, .. } => match value.as_str() {
                "input" => Ok(WidgetRole::Input),
                "output" => Ok(WidgetRole::Output),
                "indicator" => Ok(WidgetRole::Indicator),
                "parameter" => Ok(WidgetRole::Parameter),
                "decoration" => Ok(WidgetRole::Decoration),
                _ => error!("Unrecognized widget role: '{}'", value),
            },
            _ => error!(
                "{} cannot be interpreted as a widget role",
                self.type_name()
            ),
        }
    }
    fn to_widget(&self) -> GenericResult<TRef<Widget>> {
        match self {
            SgBuilding::External { iri } => match iri.as_str() {
                "sg:demo-panel" => Ok(DEMO_PANEL.clone()),
                _ => error!("Unknown external widget: {}", iri),
            },
            SgBuilding::Widget { widget, .. } => Ok(widget.clone()),
            _ => error!("{} cannot be interpreted as a widget", self.type_name()),
        }
    }
    fn to_placed_widget(&self) -> GenericResult<PlacedWidget> {
        match self {
            SgBuilding::Widget { widget, position } => Ok(PlacedWidget {
                widget: widget.clone(),
                position: position.clone(),
            }),
            _ => error!("{} cannot be interpreted as a widget", self.type_name()),
        }
    }
    fn to_building_vec(&self) -> GenericResult<Vec<Rc<SgBuilding>>> {
        self.to_vec(|b| Ok(b.clone()))
    }
    fn to_vec<T>(&self, map: fn(&Rc<SgBuilding>) -> GenericResult<T>) -> GenericResult<Vec<T>> {
        let mut result: Vec<T> = vec![];
        let mut building = self;
        while match building {
            SgBuilding::ListNode { first, rest } => {
                result.push(map(first)?);
                building = &*rest;
                true
            }
            SgBuilding::External { iri } if iri == &names::NIL => false,
            _ => {
                return error(format!(
                    "Got a {} while expecting a list node",
                    building.type_name()
                ));
            }
        } {}
        Ok(result)
    }
    fn to_widget_bounds(&self) -> GenericResult<WidgetBounds> {
        match self {
            SgBuilding::Literal { value, .. } => Ok(crate::dimension::parse_widget_bounds(value)?),
            _ => return error!("Can't convert {} to widget bounds", self.type_name()),
        }
    }
    fn to_widget_position(&self) -> GenericResult<WidgetPosition> {
        match self {
            SgBuilding::Literal { value, .. } => {
                Ok(crate::dimension::parse_widget_position(value)?)
            }
            _ => return error!("Can't convert {} to widget position", self.type_name()),
        }
    }
}

trait FromRdfBuilder {
    fn set_attr(&mut self, predicate_iri: &str, obj: &Rc<SgBuilding>) -> GenericResult<()>;
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>>;
}

struct DeviceBuilder {
    title: Option<String>,
    description: Option<String>,
    components: Vec<TRef<DeviceComponent>>,
}
impl DeviceBuilder {
    fn new() -> Self {
        Self {
            title: None,
            description: None,
            components: Vec::new(),
        }
    }
}
impl FromRdfBuilder for DeviceBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<SgBuilding>) -> GenericResult<()> {
        match predicate_iri {
            names::DC_TITLE => {
                self.title = Some(object.to_string()?);
            }
            names::DC_DESCRIPTION => {
                self.description = Some(object.to_string()?);
            }
            names::DEVICE_COMPONENTS => {
                self.components = object.to_vec(|buildingrc| match &**buildingrc {
                    SgBuilding::Component(c) => Ok(c.clone()),
                    _ => error(format!(
                        "{} doesn't represent a device component",
                        buildingrc.type_name()
                    )),
                })?;
            }
            _ => return unhandled_predicate!(predicate_iri),
        }
        Ok(())
    }
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>> {
        Ok(Rc::new(SgBuilding::Device(TRef::new(DevicePrototype {
            description: self.description,
            components: self.components,
        }))))
    }
}

struct InputBuilder {
    name: Option<String>,
    title: Option<String>,
    signal_type: Option<SignalType>,
    is_polyphonic: bool,
}
impl InputBuilder {
    fn new() -> Self {
        Self {
            name: None,
            title: None,
            signal_type: None,
            is_polyphonic: false,
        }
    }
}
impl FromRdfBuilder for InputBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<SgBuilding>) -> GenericResult<()> {
        match predicate_iri {
            names::COMPONENT_NAME => self.name = Some(object.to_string()?),
            names::DC_TITLE => self.title = Some(object.to_string()?),
            names::COMPONENT_IS_POLYPHONIC => self.is_polyphonic = object.to_bool()?,
            names::COMPONENT_SIGNAL_TYPE => self.signal_type = Some(object.to_signal_type()?),
            _ => return unhandled_predicate!(predicate_iri),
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
                title: self.title,
                signal_type: self.signal_type.unwrap_or(SignalType::Unitless),
            },
        ))))
    }
}

struct ParamBuilder {
    name: Option<String>,
    title: Option<String>,
    unit_postfix: Option<String>,
    min_value: f64,
    max_value: f64,
    default_value: f64,
}
impl ParamBuilder {
    fn new() -> Self {
        Self {
            name: None,
            title: None,
            unit_postfix: None,
            min_value: 0.0,
            max_value: 1.0,
            default_value: 0.0,
        }
    }
}
impl FromRdfBuilder for ParamBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<SgBuilding>) -> GenericResult<()> {
        match predicate_iri {
            names::COMPONENT_NAME => self.name = Some(object.to_string()?),
            names::DC_TITLE => self.title = Some(object.to_string()?),
            names::PARAM_MIN_VALUE => self.min_value = object.to_number()?,
            names::PARAM_MAX_VALUE => self.max_value = object.to_number()?,
            names::PARAM_DEFAULT_VALUE => self.max_value = object.to_number()?,
            names::PARAM_UNIT_POSTFIX => self.unit_postfix = Some(object.to_string()?),
            _ => return unhandled_predicate!(predicate_iri),
        }
        Ok(())
    }
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>> {
        Ok(Rc::new(SgBuilding::Component(TRef::new(
            DeviceComponent::Parameter {
                name: match &self.name {
                    Some(n) => n,
                    None => "",
                }
                .to_string(),
                title: self.title,
                unit_postfix: self.unit_postfix,
                min_value: self.min_value,
                max_value: self.max_value,
                default_value: self.default_value,
            },
        ))))
    }
}

struct OutputBuilder {
    component_type: OutputType,
    name: String,
    title: Option<String>,
    signal_type: Option<SignalType>,
    channel_count_expression: Option<TRef<Expression>>,
    value_expression: Option<TRef<Expression>>,
}
impl OutputBuilder {
    fn new(component_type: OutputType) -> Self {
        Self {
            component_type: component_type,
            name: "".to_string(),
            title: None,
            signal_type: None,
            channel_count_expression: None,
            value_expression: None,
        }
    }
}
impl FromRdfBuilder for OutputBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<SgBuilding>) -> GenericResult<()> {
        match predicate_iri {
            names::COMPONENT_NAME => self.name = object.to_string()?,
            names::DC_TITLE => self.title = Some(object.to_string()?),
            names::COMPONENT_IS_POLYPHONIC => error(format!("isPolyphonic does not make sense for a {:?} component; set channelCountExpression, instead", self.component_type))?,
            names::COMPONENT_SIGNAL_TYPE => self.signal_type = Some(object.to_signal_type()?),
            names::COMPONENT_CHANNEL_COUNT_EXPRESSION => {
                match self.component_type {
                    OutputType::Output | OutputType::Buffer => {
                        self.channel_count_expression = Some(object.to_expression()?);
                    }
                    OutputType::Indicator => {
                        return error(format!("channelCountExpression does not make sense for a {:?} component", self.component_type));
                    }
                }
            }
            names::COMPONENT_VALUE_EXPRESSION => self.value_expression = Some(object.to_expression()?),
            _ => return unhandled_predicate!(predicate_iri),
        }
        Ok(())
    }
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>> {
        Ok(Rc::new(SgBuilding::Component(TRef::new(
            match self.component_type {
                OutputType::Output => DeviceComponent::Output {
                    name: self.name,
                    title: self.title,
                    signal_type: self.signal_type.unwrap_or(SignalType::Unitless),
                    channel_count_expression: self.channel_count_expression.unwrap(),
                    value_expression: require_consume(
                        self.value_expression,
                        "Output component requires a valueExpression",
                    )?,
                },
                OutputType::Buffer => DeviceComponent::Buffer {
                    name: self.name,
                    title: self.title,
                    channel_count_expression: self.channel_count_expression.unwrap(),
                    value_expression: require_consume(
                        self.value_expression,
                        "Buffer component requires a valueExpression",
                    )?,
                },
                OutputType::Indicator => DeviceComponent::Indicator {
                    name: self.name,
                    title: self.title,
                    value_expression: require_consume(
                        self.value_expression,
                        "Indicator component requires a brightnessExpression",
                    )?,
                },
            },
        ))))
    }
}

struct VcvModelBuilder {
    slug: Option<String>,
    title: Option<String>,
    description: Option<String>,
    device: Option<TRef<DevicePrototype>>,
    panel: Option<TRef<Widget>>,
}
impl VcvModelBuilder {
    fn new() -> Self {
        Self {
            slug: None,
            title: None,
            description: None,
            device: None,
            panel: None,
        }
    }
}
impl FromRdfBuilder for VcvModelBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<SgBuilding>) -> GenericResult<()> {
        match predicate_iri {
            names::VCV_SLUG => {
                self.slug = Some(object.to_string()?);
            }
            names::DC_DESCRIPTION => {
                self.description = Some(object.to_string()?);
            }
            names::DC_TITLE => {
                self.title = Some(object.to_string()?);
            }
            names::VCV_MODEL_DEVICE => {
                self.device = Some(object.to_device()?);
            }
            names::VCV_MODEL_PANEL => {
                self.panel = Some(object.to_widget()?);
            }
            _ => return unhandled_predicate!(predicate_iri),
        }
        Ok(())
    }
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>> {
        Ok(Rc::new(SgBuilding::VcvModel {
            slug: match self.slug {
                Some(slug) => slug,
                None => return error!("VCV model lacks a slug"),
            },
            title: self.title,
            description: self.description,
            device: match self.device {
                Some(device) => device,
                None => return error!("VCV model lacks a device"),
            },
            panel: match self.panel {
                Some(panel) => panel,
                None => return error!("VCV model lacks a panel"),
            },
        }))
    }
}

struct VcvPluginBuilder {
    plugin: vcv::Plugin,
    next_key: u32,
    // We translate formatted pointers into sequential
    // numbers so that the output matches between runs
    object_keys: HashMap<String, String>,
}
impl VcvPluginBuilder {
    fn next_key(&mut self) -> u32 {
        let v = self.next_key;
        self.next_key = v + 1;
        return v;
    }
    fn key_for<U>(&mut self, prefix: &str, tref: &TRef<U>) -> String {
        let key_key = format!("{:p}", *tref);
        match self.object_keys.get(&key_key) {
            Some(key) => key.clone(),
            None => {
                let new_key = format!("{}{}", prefix, self.next_key());
                self.object_keys.insert(key_key, new_key.clone());
                new_key
            }
        }
    }
    fn maybe_add_device(&mut self, device: &TRef<DevicePrototype>) -> String {
        let key = self.key_for("device ", device);
        if !self.plugin.devices.contains_key(&key) {
            self.plugin.devices.insert(key.clone(), device.clone());
        }
        key
    }
    fn maybe_add_panel(&mut self, panel: &TRef<Widget>) -> String {
        let key = self.key_for("panel ", panel);
        if !self.plugin.panels.contains_key(&key) {
            self.plugin.panels.insert(key.clone(), panel.clone());
        }
        key
    }
    fn new() -> Self {
        Self {
            plugin: vcv::Plugin {
                slug: "".to_string(),
                title: None,
                brand_name: None,
                version: None,
                description: None,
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
        match predicate_iri {
            names::VCV_SLUG => {
                self.plugin.slug = object.to_string()?;
            }
            names::DC_DESCRIPTION => {
                self.plugin.description = Some(object.to_string()?);
            }
            names::DC_TITLE => {
                self.plugin.title = Some(object.to_string()?);
            }
            names::VCV_BRAND_NAME => {
                self.plugin.brand_name = Some(object.to_string()?);
            }
            names::VCV_VERSION => {
                let ver_string = object.to_string()?;
                self.plugin.version = vcv::PartialVcvPluginVersion::parse(&ver_string);
                if self.plugin.version.is_none() {
                    return error!("VCV version string should be of form 'x.<MINOR>.<REVISION>'; failed to parse '{}'", &ver_string);
                }
            }
            names::VCV_PLUGIN_MODELS => {
                for modbuild in object.to_building_vec()? {
                    match &*modbuild {
                        SgBuilding::VcvModel {
                            slug,
                            title,
                            description,
                            device,
                            panel,
                        } => {
                            let device_key = self.maybe_add_device(device);
                            let panel_key = self.maybe_add_panel(panel);
                            self.plugin.models.insert(
                                slug.clone(),
                                vcv::Model {
                                    title: title.clone(),
                                    description: description.clone(),
                                    device_key: device_key,
                                    panel_key: panel_key,
                                },
                            );
                        }
                        _ => return error!("Can't use {:?} as VCV model", modbuild),
                    };
                }
            }
            _ => return unhandled_predicate!(predicate_iri),
        };
        Ok(())
    }
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>> {
        if self.plugin.slug.is_empty() {
            return error!("Plugin has no slug");
        }
        Ok(Rc::new(SgBuilding::VcvPlugin(TRef::new(self.plugin))))
    }
}

struct WidgetBuilder {
    class_name: String,
    name: Option<String>,
    role: Option<WidgetRole>,
    text: Option<String>,
    surface_texture: TRef<SurfaceTexture>,
    position: WidgetPosition,
    bounds: Option<WidgetBounds>,
    components: Vec<PlacedWidget>,
}
impl WidgetBuilder {
    fn new(class_name: &str) -> Self {
        Self {
            class_name: class_name.to_string(),
            name: None,
            role: None,
            text: None,
            position: WidgetPosition { x: 0.0, y: 0.0 },
            surface_texture: TRef::new(SurfaceTexture::Default),
            bounds: None,
            components: Vec::new(),
        }
    }
}
fn require<'a, X>(thing: &'a Option<X>, message: &str) -> GenericResult<&'a X> {
    match thing {
        Some(x) => Ok(x),
        None => error!(message),
    }
}
fn require_consume<X>(thing: Option<X>, message: &str) -> GenericResult<X> {
    match thing {
        Some(x) => Ok(x),
        None => error!(message),
    }
}

impl FromRdfBuilder for WidgetBuilder {
    fn set_attr(&mut self, predicate_iri: &str, object: &Rc<SgBuilding>) -> GenericResult<()> {
        match predicate_iri {
            names::WIDGET_BOUNDS => self.bounds = Some(object.to_widget_bounds()?),
            names::WIDGET_POSITION => self.position = object.to_widget_position()?,
            names::WIDGET_SURFACE_TEXTURE => self.surface_texture = object.to_surface_texture()?,
            names::WIDGET_COMPONENTS => {
                self.components = object.to_vec(|b: &Rc<SgBuilding>| b.to_placed_widget())?
            }
            names::WIDGET_ROLE => self.role = Some(object.to_widget_role()?),
            names::WIDGET_NAME => self.name = Some(object.to_string()?),
            names::WIDGET_TEXT => self.text = Some(object.to_string()?),
            _ => return unhandled_predicate!(predicate_iri),
        }
        Ok(())
    }
    fn to_object(self: Box<Self>) -> GenericResult<Rc<SgBuilding>> {
        let role = match self.role {
            Some(role) => role,
            None => WidgetRole::Decoration,
        };
        let widget = match role {
            WidgetRole::Parameter => TRef::new(Widget::Parameter {
                name: require(&self.name, "parameter widgets must have a name")?.clone(),
                class_name: self.class_name.clone(),
            }),
            WidgetRole::Input => TRef::new(Widget::Input {
                name: require(&self.name, "input widgets must have a name")?.clone(),
                class_name: self.class_name.clone(),
            }),
            WidgetRole::Output => TRef::new(Widget::Output {
                name: require(&self.name, "output widgets must have a name")?.clone(),
                class_name: self.class_name.clone(),
            }),
            WidgetRole::Indicator => TRef::new(Widget::Light {
                name: require(&self.name, "light widgets must have a name")?.clone(),
                class_name: self.class_name.clone(),
            }),
            WidgetRole::Decoration => {
                if !self.components.is_empty() {
                    TRef::new(Widget::Panel {
                        //class_name: self.class_name.clone(),
                        bounds: match self.bounds {
                            Some(bounds) => bounds,
                            None => {
                                return error!(
                                    "Panel (any widget with components) must have bounds"
                                )
                            }
                        },
                        widgets: self.components,
                        surface_texture: self.surface_texture,
                    })
                } else if self.text.is_some() {
                    TRef::new(Widget::Label {
                        class_name: self.class_name.clone(),
                        text: self.text.unwrap(),
                    })
                } else {
                    // Probably more cases
                    TRef::new(Widget::Decoration {
                        class_name: self.class_name.clone(),
                    })
                }
            }
        };

        Ok(Rc::new(SgBuilding::Widget {
            position: self.position,
            widget: widget,
        }))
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
            names::FIRST => self.first = Some(object.clone()),
            names::REST => self.rest = Some(object.clone()),
            names::RDF_TYPE => {}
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

fn names_widget_class(type_ref: &str) -> bool {
    match type_ref {
        names::P0002_PANEL => true,
        _ if type_ref.starts_with(names::VCV_WIDGET_PREFIX) => true,
        _ if type_ref.starts_with(names::P0002_WIDGET_PREFIX) => true,
        _ => false,
    }
}

fn new_builder_for_type(type_ref: &str) -> GenericResult<Box<dyn FromRdfBuilder>> {
    match type_ref {
        names::DEVICE => Ok(Box::new(DeviceBuilder::new())),
        names::INPUT_COMPONENT => Ok(Box::new(InputBuilder::new())),
        names::PARAM_COMPONENT => Ok(Box::new(ParamBuilder::new())),
        names::BUFFER_COMPONENT => Ok(Box::new(OutputBuilder::new(OutputType::Buffer))),
        names::OUTPUT_COMPONENT => Ok(Box::new(OutputBuilder::new(OutputType::Output))),
        names::INDICATOR_COMPONENT => Ok(Box::new(OutputBuilder::new(OutputType::Indicator))),
        names::VCV_PLUGIN => Ok(Box::new(VcvPluginBuilder::new())),
        names::VCV_MODEL => Ok(Box::new(VcvModelBuilder::new())),
        _ if names_widget_class(type_ref) => Ok(Box::new(WidgetBuilder::new(type_ref))),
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
    // Option<Result> may have been conceptually cleaner, in a way,
    // but more of a pain to deal with.
    fn get_defined_building(&mut self, name: &String) -> GenericResult<Option<Rc<SgBuilding>>> {
        if let Some(building) = self.buildings.get(name) {
            return Ok(Some(building.clone()));
        }
        if self.builders.contains_key(name) {
            let builder: Box<dyn FromRdfBuilder> = self.builders.remove(name).unwrap();
            let building = builder.to_object()?;
            self.buildings.insert(name.clone(), building.clone());
            return Ok(Some(building));
        }

        Ok(None)
    }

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

        if pred_iri == names::RDF_TYPE {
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
        } else if pred_iri == names::FIRST {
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
                let idish = iri.to_string();
                match self.get_defined_building(&idish)? {
                    Some(building) => building,
                    None => {
                        // Any name not defined we'll say is an external reference!
                        Rc::new(SgBuilding::External {
                            iri: iri.to_string(),
                        })
                    }
                }
            }
            Term::BlankNode(bn) => {
                let idish = bn.to_string();
                match self.get_defined_building(&idish)? {
                    Some(building) => building,
                    None => return error(format!("Object '{}' not defined before use", &idish)),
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
