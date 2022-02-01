// Stuff for generating VCV Rack

pub mod demoplugin;

use crate::codegen::cpp::{
    self, ComponentValueCppifierPtr, CppExprRef, TogvmCppExpressionContext, TogvmCppableFunction,
};
use crate::model::device::{DeviceComponent, DevicePrototype, SignalType};
use crate::model::widget::{SurfaceTexture, Widget, WidgetBounds, WidgetPosition};
use crate::util::TRef;
use regex::Regex;
use std::collections::{HashMap, HashSet};
use std::fmt::Display;

#[derive(Debug)]
pub struct Model {
    pub title: Option<String>,
    pub description: Option<String>,
    pub device_key: String,
    pub panel_key: String,
}

#[derive(Debug, Clone, Copy)]
pub struct PartialVcvPluginVersion {
    // Major version is determined by the generator!
    pub minor: u32,
    pub revision: u32,
}
impl PartialVcvPluginVersion {
    pub fn for_vcv_major_version(&self, major: u32) -> VcvPluginVersion {
        return VcvPluginVersion {
            major: major,
            minor: self.minor,
            revision: self.revision,
        };
    }
    pub fn parse(vstr: &str) -> Option<PartialVcvPluginVersion> {
        VCV_PLUGIN_VERSION_REGEX.captures(vstr).and_then(|cap| {
            Some(PartialVcvPluginVersion {
                minor: cap.get(1).unwrap().as_str().parse::<u32>().unwrap(),
                revision: cap.get(2).unwrap().as_str().parse::<u32>().unwrap(),
            })
        })
    }
}
impl Display for PartialVcvPluginVersion {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "x.{}.{}", self.minor, self.revision)
    }
}

#[derive(Debug)]
pub struct VcvPluginVersion {
    pub major: u32,
    pub minor: u32,
    pub revision: u32,
}
impl Display for VcvPluginVersion {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}.{}.{}", self.major, self.minor, self.revision)
    }
}

lazy_static! {
    static ref VCV_PLUGIN_VERSION_REGEX: Regex =
        Regex::new(r"(?x) (?i) x \. ([0-9]+) \. ([0-9]+) $").unwrap();
    static ref OUTPUT_SUFFIX_REGEX: Regex = Regex::new(r"(?x) (?i) \s+ out(?:put)? $").unwrap();
    static ref INPUT_SUFFIX_REGEX: Regex = Regex::new(r"(?x) (?i) \s+ in(?:put)? $").unwrap();
    static ref LIGHT_SUFFIX_REGEX: Regex = Regex::new(r"(?x) (?i) \s+ light $").unwrap();
}

#[derive(Debug)]
pub struct Plugin {
    pub slug: String,
    pub version: Option<PartialVcvPluginVersion>,
    pub title: Option<String>, // 'name', not to be confused with slug
    pub brand_name: Option<String>,
    pub description: Option<String>,
    // Keys will be used as suggested class names
    pub devices: HashMap<String, TRef<DevicePrototype>>,
    pub panels: HashMap<String, TRef<Widget>>,
    // Key is slug
    pub models: HashMap<String, Model>,
}

struct CppVcvModuleClass {
    // Map component names to SOME_ENUM_VALUE
    component_number_names: HashMap<String, String>,
    class_definition: cpp::ClassDefinition,
}

/// How many volts represents the internal value 1 for the given signal type?
fn vcv_voltage_multiplier(signal_type: &SignalType) -> f32 {
    match signal_type {
        SignalType::Unitless => 1.0,
        SignalType::UnitPerOctave => 1.0,
        SignalType::UnitUnipolarCv => 10.0,
        SignalType::UnitBipolarCv => 5.0,
        SignalType::HalfUnitBipolarCv => 10.0, // -0.5 becomes -5
        SignalType::FullySaturatedAudio => 10.0,
        SignalType::AudioOrBipolarCv => 5.0,
    }
}

lazy_static! {
    static ref STD_STRING_TYPE: TRef<dyn cpp::Type> = cpp::named_type("std::string");
    static ref VOID_TYPE: TRef<dyn cpp::Type> = cpp::named_type("void");
    static ref PROCESSARGS_CONST_REF_TYPE: TRef<dyn cpp::Type> =
        cpp::ref_type(cpp::const_type(cpp::named_type("ProcessArgs")));
    static ref PLUGIN_POINTER_TYPE: TRef<dyn cpp::Type> = cpp::ptr_type(cpp::named_type("Plugin"));
    static ref PUBLIC_MARKER: TRef<dyn cpp::Statement> = TRef::new(cpp::MemberVisibility::Public);
    static ref CHANNEL_LOOP_VAR: TRef<dyn cpp::Expression> = cpp::identifier("channel");
}

use core::cmp::Ordering;

pub enum ValueNode {
    Input {
        // Value and channel count come directly from
    // an input or parameter component
    // Name is implied based on the node name!
    //component_name: String,
    //attribute_name: String
    },
    Generated {
        channel_count_expression: TRef<Expression>,
        value_expression: TRef<Expression>,
    },
}

fn component_attribute_node_name(cn: &str, an: &str) -> String {
    format!("{}.{}", cn, an)
}

struct Range {
    min: f64,
    max: f64,
}
impl Range {
    fn is_zero(&self) -> bool {
        self.min == 0.0 && self.max == 0.0
    }
}

#[derive(Eq, PartialEq)]
enum MemoizationState {
    NotStarted,
    InProgress,
    Complete,
}

struct OrderedValueNode<'a> {
    node_name: String,
    count_state: MemoizationState,
    // How many other nodes does this one depend on?
    dependee_count: u32,
    max_delay_samples: u32,
    value_node: &'a ValueNode,
    // Is this a 'root' node that is needed even if not referenced by other nodes (e.g. an output)
    is_root: bool,
}
impl OrderedValueNode<'_> {
    fn is_used(&self) -> bool {
        self.is_root || self.count_state == MemoizationState::Complete
    }
}
impl PartialEq for OrderedValueNode<'_> {
    fn eq(&self, other: &Self) -> bool {
        self.dependee_count == other.dependee_count
    }
}
impl Eq for OrderedValueNode<'_> {}
impl PartialOrd for OrderedValueNode<'_> {
    fn partial_cmp(&self, other: &Self) -> Option<Ordering> {
        Some(self.dependee_count.cmp(&other.dependee_count))
    }
}
impl Ord for OrderedValueNode<'_> {
    fn cmp(&self, other: &Self) -> Ordering {
        self.dependee_count.cmp(&other.dependee_count)
    }
}

//// Somewhat generic ValueNode stuff;
//// maybe could go in, like, cppvaluenode.rs or something

use crate::model::expression::{ComponentValueChannel, Expression};

pub fn cpp_foreach_channel(
    channel_count_expr: TRef<dyn cpp::Expression>,
    stmt: TRef<dyn cpp::Statement>,
) -> TRef<dyn cpp::Statement> {
    TRef::new(cpp::ForLoop {
        init_statement: cpp::expression("size_t channel = 0"),
        test_expression: TRef::new(cpp::InfixExpression {
            symbol: "<".to_string(),
            argument_expressions: vec![CHANNEL_LOOP_VAR.clone(), channel_count_expr],
        }),
        update_statement: cpp::expression("++channel"),
        body: stmt,
    })
}

fn expression_value_range(expr: &TRef<Expression>) -> Range {
    match &**expr {
        Expression::LiteralFloat { literal_value } => Range {
            min: *literal_value,
            max: *literal_value,
        },
        // TODO: support http://ns.nuke24.net/TOGVM/Functions/Clamp( ... )
        _ => panic!("Can't determine range for {} expression", expr.type_name()),
    }
}

struct ValueNodeOrderer<'a> {
    nodes: HashMap<String, OrderedValueNode<'a>>,
}
impl<'a> ValueNodeOrderer<'a> {
    fn new() -> Self {
        Self {
            nodes: HashMap::new(),
        }
    }
    fn add_node(&mut self, node_name: &str, value_node: &'a ValueNode, is_root: bool) {
        self.nodes.insert(
            node_name.to_string(),
            OrderedValueNode {
                node_name: node_name.to_string(),
                count_state: MemoizationState::NotStarted,
                dependee_count: 0,
                max_delay_samples: 0,
                value_node: value_node,
                is_root: is_root,
            },
        );
    }

    fn indicate_node_max_delay_samples(&mut self, node_name: &String, max: f64) {
        if max < 0.0 {
            panic!(
                "Sub-zero delay passed to indicate_node_max_delay_samples( \"{}\", {}",
                node_name, max
            );
        }
        if max == 0.0 {
            return;
        }
        match self.nodes.get_mut(node_name) {
            None => panic!("No such node as {}", node_name),
            Some(node) => {
                node.max_delay_samples = std::cmp::max(max.ceil() as u32, node.max_delay_samples)
            }
        }
    }

    fn count_expression_dependees(&mut self, expr: &TRef<Expression>) -> u32 {
        match &**expr {
            Expression::LiteralFloat { .. } => 0,
            Expression::FunctionApplication {
                function_expression,
                argument_expressions,
            } => {
                let mut count = self.count_expression_dependees(&function_expression);
                for arg in argument_expressions {
                    count += self.count_expression_dependees(&arg);
                }
                count
            }
            Expression::ComponentValue {
                component_name,
                attribute_name,
                channel: _,
                delay_samples_expression,
            } => {
                let node_name = format!("{}.{}", component_name, attribute_name);
                let range = expression_value_range(&delay_samples_expression);
                self.indicate_node_max_delay_samples(&node_name, range.max);
                if range.min < 1.0 {
                    self.calculate_node_order(&node_name)
                } else {
                    0
                }
            }
            Expression::Variable { .. } => 0, // Function references, etc.
            Expression::IfElseChain {
                conditionals,
                default_value_expression,
            } => {
                let mut count = self.count_expression_dependees(&default_value_expression);
                for c in conditionals {
                    count += self.count_expression_dependees(&c.condition_expression);
                    count += self.count_expression_dependees(&c.value_expression);
                }
                count
            }
            _ => {
                panic!(
                    "count_expression_dependees no supporty {}",
                    Expression::type_name(&**expr)
                )
            }
        }
    }

    fn calculate_node_order(&mut self, node_name: &str) -> u32 {
        // Clone TRefs for expressions first
        // so Rust doesn't complain about multiple mutable references
        let (channel_count_expression, value_expression) = match self.nodes.get_mut(node_name) {
            None => panic!("No such node as {}", node_name),
            Some(node) => match node.count_state {
                MemoizationState::Complete => return node.dependee_count,
                MemoizationState::InProgress => panic!("Recursive depency in {}", node_name),
                MemoizationState::NotStarted => {
                    node.count_state = MemoizationState::InProgress;
                    match node.value_node {
                        ValueNode::Input { .. } => {
                            node.count_state = MemoizationState::Complete;
                            return node.dependee_count;
                        }
                        ValueNode::Generated {
                            channel_count_expression,
                            value_expression,
                        } => (channel_count_expression.clone(), value_expression.clone()),
                    }
                }
            },
        };

        let dependee_count = 1
            + self.count_expression_dependees(&channel_count_expression)
            + self.count_expression_dependees(&value_expression);

        let mut node = self.nodes.get_mut(node_name).unwrap();
        node.count_state = MemoizationState::Complete;
        node.dependee_count = dependee_count;
        dependee_count
    }
    fn get_ordered_nodes(&mut self) -> Vec<&OrderedValueNode> {
        let node_names: Vec<String> = self
            .nodes
            .iter()
            .filter(|(_k, v)| v.is_root)
            .map(|(k, _v)| k.clone())
            .collect();
        for name in &node_names {
            self.calculate_node_order(name);
        }
        let mut nodes: Vec<&OrderedValueNode> = self.nodes.values().collect();
        nodes.retain(|node| node.is_used());
        nodes.sort();
        nodes
    }
}

use crate::wordutil::{camel_case, const_case, upper_camel_case};
use std::io; // For io::Result, Error, which maybe is silly

fn compile_error<V>(text: String) -> io::Result<V> {
    Err(io::Error::new(io::ErrorKind::Other, text))
}

macro_rules! compile_error {
    ($string:expr) => (compile_error($string.to_string()));
    ($format:expr, $($y:expr),+) => (compile_error(format!($format, $($y),+)));
}

/** Used while compiling the module class.
 * Maps a value node name (e.g. 'gate.value')
 * to the corresponding input or parameter */
enum VCVInputish {
    Param {
        vcv_param_expr: TRef<dyn cpp::Expression>,
    },
    Input {
        vcv_input_expr: TRef<dyn cpp::Expression>,
        signal_type: SignalType,
    },
}

fn infix_cppable(name: &str, cppsym: &str) -> Box<TogvmCppableFunction> {
    let _stored_name = name.to_string();
    let stored_sym = cppsym.to_string();
    Box::new(move |ctx, args| {
        let mut cpp_args = vec![];
        for arg in args {
            cpp_args.push(ctx.togvm_expression_to_cpp(arg)?);
        }
        Ok(TRef::new(cpp::InfixExpression {
            symbol: stored_sym.clone(),
            argument_expressions: cpp_args,
        }))
    })
}
// Anything number, number -> bool
fn comparison_cppable(name: &str, cppsym: &str) -> Box<TogvmCppableFunction> {
    infix_cppable(name, cppsym)
}
fn prefix_cppable(_name: &str, funcname: &str) -> Box<TogvmCppableFunction> {
    // For now, just assume the right number of arguments has been passed in
    //let stored_name = name.to_string();
    let stored_funcexp = cpp::identifier(funcname);
    Box::new(move |ctx, args| {
        let mut cpp_args = vec![];
        for arg in args {
            cpp_args.push(ctx.togvm_expression_to_cpp(arg)?);
        }
        Ok(TRef::new(cpp::FunctionCall {
            function_expression: stored_funcexp.clone(),
            template_argument_expressions: vec![],
            argument_expressions: cpp_args,
        }))
    })
}

fn const_name(prefix: &str, rest: &str) -> String {
    const_case(&format!("{} {}", prefix, rest))
}

const VCV_COMPONENT_PREFIX: &str = "http://ns.nuke24.net/SynthGen2100/Widget/VCV/";
const P0002_COMPONENT_PREFIX: &str = "http://ns.nuke24.net/SynthGen2100/Widget/P0002/";

fn component_to_cpp_class_name(class_name: &str) -> Option<String> {
    match class_name {
        "http://ns.nuke24.net/SynthGen2100/Widget/VCV/MediumRedLight" => {
            Some("MediumLight<RedLight>".to_string())
        }
        _ if class_name.starts_with(VCV_COMPONENT_PREFIX) => {
            Some(class_name[VCV_COMPONENT_PREFIX.len()..].to_string())
        }
        _ if class_name.starts_with(P0002_COMPONENT_PREFIX) => Some(format!(
            "sg2100::vcv::{}",
            &class_name[P0002_COMPONENT_PREFIX.len()..]
        )),
        _ => None,
    }
}

fn get_in_map_or_error<'a, T>(
    name: &str,
    map: &'a HashMap<String, T>,
    desc: &str,
) -> io::Result<&'a T> {
    if map.contains_key(name) {
        Ok(map.get(name).unwrap())
    } else {
        compile_error!("No {} found named '{}'", desc, name)
    }
}

fn component_title(title: &Option<String>, name: &str, remove_postfix: &Regex) -> String {
    let mut tval: &str = title.as_ref().map(|s| s.as_str()).unwrap_or(name);
    let postfix_pos = remove_postfix.find(tval);
    if postfix_pos.is_some() {
        tval = &tval[..postfix_pos.unwrap().start()];
    }
    return tval.to_string();
}

struct VcvPluginCppifier {
    used_identifiers: HashSet<String>,
}
impl VcvPluginCppifier {
    fn new_identifier(&mut self, sugg: &str) -> String {
        let mut how_about = format!("{}", sugg);
        let mut number = 1;
        while self.used_identifiers.contains(&how_about) {
            number = number + 1;
            how_about = format!("{}_{}", sugg, number);
        }
        self.used_identifiers.insert(how_about.clone());
        how_about
    }

    fn new_const_name(&mut self, prefix: &str, postfix: &str) -> String {
        self.new_identifier(&const_name(prefix, postfix))
    }

    fn convert_from_input(&self, expr: CppExprRef, signal_type: &SignalType) -> CppExprRef {
        match vcv_voltage_multiplier(signal_type) {
            multiplier if multiplier == 1.0 => expr,
            multiplier => cpp::infix(expr, "/", cpp::literal_float32(multiplier)),
        }
    }

    fn convert_to_output(&self, expr: CppExprRef, signal_type: &SignalType) -> CppExprRef {
        match vcv_voltage_multiplier(signal_type) {
            multiplier if multiplier == 1.0 => expr,
            multiplier => cpp::infix(expr, "*", cpp::literal_float32(multiplier)),
        }
    }

    pub fn vcv_module_config_to_cpp(
        &mut self,
        vcvmod: &DevicePrototype,
        class_name_suggestion: &str,
    ) -> io::Result<CppVcvModuleClass> {
        let mut input_enum_names: Vec<String> = vec![];
        let mut output_enum_names: Vec<String> = vec![];
        let mut param_enum_names: Vec<String> = vec![];
        let mut light_enum_names: Vec<String> = vec![];

        //// Pre-process components

        let mut component_number_names = HashMap::<String, String>::new();
        // Map "componentX.attributeY" => VCVInputish
        let mut inputishes = HashMap::<String, VCVInputish>::new();
        // Map "outputX" to "outputX.value"
        let mut output_value_node_names = HashMap::<String, String>::new();
        let mut indicator_value_node_names = HashMap::<String, String>::new();
        let mut root_node_names = HashSet::<String>::new();
        let mut value_nodes = HashMap::<String, ValueNode>::new();

        let vcv_inputs_expr = cpp::identifier("inputs");
        let vcv_params_expr = cpp::identifier("params");

        let mut port_config_statements: Vec<TRef<dyn cpp::Statement>> = vec![];

        for component in &vcvmod.components {
            match &**component {
                DeviceComponent::Parameter {
                    name,
                    title,
                    unit_postfix,
                    min_value,
                    max_value,
                    default_value,
                } => {
                    let number_name = self.new_const_name("PARAM", &name);
                    component_number_names.insert(name.clone(), number_name.clone());
                    param_enum_names.push(number_name.clone());
                    inputishes.insert(
                        component_attribute_node_name(name, "value"),
                        VCVInputish::Param {
                            vcv_param_expr: cpp::subscript(
                                vcv_params_expr.clone(),
                                cpp::identifier(&number_name),
                            ),
                        },
                    );
                    value_nodes.insert(
                        component_attribute_node_name(name, "value"),
                        ValueNode::Input {},
                    );
                    // https://vcvrack.com/docs/structrack_1_1engine_1_1Module#ae69440d47db74c56384c48bad32127ed
                    port_config_statements.push(cpp::funcall_stmt(
                        "configParam",
                        vec![
                            // param id, min, max, default, label, unit
                            cpp::identifier(&number_name),
                            cpp::literal_float32(*min_value as f32),
                            cpp::literal_float32(*max_value as f32),
                            cpp::literal_float32(*default_value as f32),
                            cpp::literal_string(match title {
                                Some(text) => text.as_str(),
                                None => "",
                            }),
                            cpp::literal_string(match unit_postfix {
                                Some(text) => text.as_str(),
                                None => "",
                            }),
                        ],
                    ));
                }
                DeviceComponent::Input {
                    name,
                    title,
                    signal_type,
                } => {
                    let number_name = self.new_const_name("IN", &name);
                    let value_node_name = component_attribute_node_name(name, "value");
                    component_number_names.insert(name.clone(), number_name.clone());
                    input_enum_names.push(number_name.clone());
                    inputishes.insert(
                        value_node_name.clone(),
                        VCVInputish::Input {
                            signal_type: *signal_type,
                            vcv_input_expr: cpp::subscript(
                                vcv_inputs_expr.clone(),
                                cpp::identifier(&number_name),
                            ),
                        },
                    );
                    value_nodes.insert(value_node_name.clone(), ValueNode::Input {});
                    port_config_statements.push(cpp::funcall_stmt(
                        "configInput",
                        vec![
                            cpp::identifier(&number_name),
                            cpp::literal_string(&component_title(
                                &title,
                                &name,
                                &INPUT_SUFFIX_REGEX,
                            )),
                        ],
                    ));
                }
                DeviceComponent::Buffer {
                    name,
                    title: _,
                    channel_count_expression,
                    value_expression,
                } => {
                    value_nodes.insert(
                        component_attribute_node_name(name, "value"),
                        ValueNode::Generated {
                            channel_count_expression: channel_count_expression.clone(),
                            value_expression: value_expression.clone(),
                        },
                    );
                }
                DeviceComponent::Output {
                    name,
                    title,
                    signal_type: _, // We'll check it later!
                    channel_count_expression,
                    value_expression,
                } => {
                    let number_name = self.new_const_name("OUT", &name);
                    component_number_names.insert(name.clone(), number_name.clone());
                    output_enum_names.push(number_name.clone());

                    let value_node_name = component_attribute_node_name(name, "value");
                    output_value_node_names.insert(name.clone(), value_node_name.clone());
                    root_node_names.insert(value_node_name.clone());

                    value_nodes.insert(
                        value_node_name,
                        ValueNode::Generated {
                            channel_count_expression: channel_count_expression.clone(),
                            value_expression: value_expression.clone(),
                        },
                    );
                    port_config_statements.push(cpp::funcall_stmt(
                        "configOutput",
                        vec![
                            cpp::identifier(&number_name),
                            cpp::literal_string(&component_title(
                                &title,
                                &name,
                                &OUTPUT_SUFFIX_REGEX,
                            )),
                        ],
                    ));
                }
                DeviceComponent::Indicator {
                    name,
                    title,
                    value_expression,
                } => {
                    let number_name = self.new_const_name("LIGHT", &name);
                    component_number_names.insert(name.clone(), number_name.clone());
                    light_enum_names.push(number_name.clone());

                    let value_node_name = component_attribute_node_name(name, "value");
                    indicator_value_node_names.insert(name.clone(), value_node_name.clone());
                    root_node_names.insert(value_node_name.clone());

                    value_nodes.insert(
                        value_node_name,
                        ValueNode::Generated {
                            channel_count_expression: TRef::new(Expression::LiteralFloat {
                                literal_value: 1.0,
                            }),
                            value_expression: value_expression.clone(),
                        },
                    );
                    port_config_statements.push(cpp::funcall_stmt(
                        "configLight",
                        vec![
                            cpp::identifier(&number_name),
                            cpp::literal_string(&component_title(
                                &title,
                                &name,
                                &LIGHT_SUFFIX_REGEX,
                            )),
                        ],
                    ));
                }
            }
        }

        //// Generate component enums

        let num_params_name = self.new_identifier("NUM_PARAMS");
        let num_inputs_name = self.new_identifier("NUM_INPUTS");
        let num_outputs_name = self.new_identifier("NUM_OUTPUTS");
        let num_lights_name = self.new_identifier("NUM_LIGHTS");

        param_enum_names.push(num_params_name.clone());
        input_enum_names.push(num_inputs_name.clone());
        output_enum_names.push(num_outputs_name.clone());
        light_enum_names.push(num_lights_name.clone());

        let param_ids_enum = TRef::new(cpp::EnumDefinition {
            enum_name: "ParamIDs".to_string(),
            value_names: param_enum_names,
        });
        let input_ids_enum = TRef::new(cpp::EnumDefinition {
            enum_name: "InputIDs".to_string(),
            value_names: input_enum_names,
        });
        let output_ids_enum = TRef::new(cpp::EnumDefinition {
            enum_name: "OutputIDs".to_string(),
            value_names: output_enum_names,
        });
        let light_ids_enum = TRef::new(cpp::EnumDefinition {
            enum_name: "LightIDs".to_string(),
            value_names: light_enum_names,
        });

        //// Pre-process value nodes

        // Node name => various info
        let mut channel_count_varnames = HashMap::<String, String>::new();
        let mut channel_count_vars = HashMap::<String, TRef<dyn cpp::Expression>>::new();
        let mut node_varnames = HashMap::<String, String>::new();
        let mut node_vars = HashMap::<String, TRef<dyn cpp::Expression>>::new();

        for (name, _node) in &value_nodes {
            let channel_count_varname =
                self.new_identifier(&camel_case(&format!("{} channel count", &name)));
            channel_count_varnames.insert(name.clone(), channel_count_varname.clone());
            channel_count_vars.insert(name.clone(), cpp::identifier(&channel_count_varname));

            let node_varname = self.new_identifier(&camel_case(&format!("{} node", &name)));
            node_varnames.insert(name.clone(), node_varname.clone());
            node_vars.insert(name.clone(), cpp::identifier(&node_varname));
        }

        //// The complicated stuff

        let mut node_instance_vars: Vec<TRef<dyn cpp::Statement>> = vec![];
        let mut process_statement_groups: Vec<TRef<dyn cpp::Statement>> = vec![];

        let mut orderer = ValueNodeOrderer::new();
        for (name, node) in &value_nodes {
            orderer.add_node(&name, &node, root_node_names.contains(name));
        }
        let ordered_nodes = orderer.get_ordered_nodes();

        let mut togvm_variable_cpp_expressions =
            HashMap::<String, TRef<dyn cpp::Expression>>::new();
        togvm_variable_cpp_expressions.insert(
            crate::names::SAMPLE_RATE.to_string(),
            cpp::identifier("args.sampleRate"),
        );
        togvm_variable_cpp_expressions.insert(
            crate::names::C4_PITCH.to_string(),
            cpp::identifier("sg2100::constants::c4Pitch"),
        );
        togvm_variable_cpp_expressions.insert(
            crate::names::A4_PITCH.to_string(),
            cpp::identifier("sg2100::constants::a4Pitch"),
        );
        togvm_variable_cpp_expressions.insert(
            crate::names::CMINUS1_PITCH.to_string(),
            cpp::identifier("sg2100::constants::cMinus1Pitch"),
        );
        togvm_variable_cpp_expressions.insert(
            crate::names::PI.to_string(),
            cpp::identifier("sg2100::constants::pi"),
        );
        togvm_variable_cpp_expressions.insert(
            crate::names::E.to_string(),
            cpp::identifier("sg2100::constants::e"),
        );

        ////

        let mut togvm_function_cppables = HashMap::<String, Box<TogvmCppableFunction>>::new();
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/IsGreaterThan".to_string(),
            comparison_cppable("IsGreaterThan", ">"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/IsGreaterThanOrEqualTo".to_string(),
            comparison_cppable("IsGreaterThanOrEqualTo", ">="),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/IsLesserThan".to_string(),
            comparison_cppable("IsLesserThan", "<"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/IsLesserThanOrEqualTo".to_string(),
            comparison_cppable("IsLesserThanOrEqualTo", "<="),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/And".to_string(),
            comparison_cppable("And", "&&"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Or".to_string(),
            comparison_cppable("Or", "||"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Clamp".to_string(),
            prefix_cppable("Clamp", "rack::math::clamp"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Max".to_string(),
            prefix_cppable("Max", "sg2100::math::max"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Min".to_string(),
            prefix_cppable("Min", "sg2100::math::min"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/AreEqual".to_string(),
            comparison_cppable("AreEqual", "=="),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/AreNotEqual".to_string(),
            comparison_cppable("AreNotEqual", "!="),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Add".to_string(),
            infix_cppable("Add", "+"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Subtract".to_string(),
            infix_cppable("Subtract", "-"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Multiply".to_string(),
            infix_cppable("Multiply", "*"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Divide".to_string(),
            infix_cppable("Divide", "/"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/FlooredDivisionModulo".to_string(),
            prefix_cppable(
                "FlooredDivisionModulo",
                "sg2100::math::flooredDivisionModulo",
            ),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/TOGVM/Functions/Exponentiate".to_string(),
            prefix_cppable("Exponentiate", "std::pow"),
        );
        togvm_function_cppables.insert(
            "http://ns.nuke24.net/SynthGen2100/Functions/Sine".to_string(),
            prefix_cppable("Sine", "std::sin"),
        );

        let component_value_cppifier: ComponentValueCppifierPtr = &|ctx, expr| match expr {
            Expression::ComponentValue {
                component_name,
                attribute_name,
                channel: ComponentValueChannel::ChannelCount,
                delay_samples_expression,
            } => {
                let target_node_name = format!("{}.{}", component_name, attribute_name);
                let delay_range = expression_value_range(&delay_samples_expression);
                if !delay_range.is_zero() {
                    return compile_error!(
                        "Can't use delay when referencing channel count for '{}'",
                        &target_node_name
                    );
                }
                match channel_count_vars.get(&target_node_name) {
                    None => compile_error!(
                        "No channel count variable for '{}' when needed",
                        &target_node_name
                    ),
                    Some(var) => Ok(var.clone()),
                }
            }
            Expression::ComponentValue {
                component_name,
                attribute_name,
                channel,
                delay_samples_expression,
            } if match channel {
                ComponentValueChannel::Min => true,
                ComponentValueChannel::Max => true,
                ComponentValueChannel::Sum => true,
                ComponentValueChannel::Specific { .. } => true,
                ComponentValueChannel::Corresponding => true,
                _ => false,
            } =>
            {
                // Anything that can be got by a method call on ValueNode
                let target_node_name = format!("{}.{}", component_name, attribute_name);
                let (methinfix, channel_expression) = match channel {
                    ComponentValueChannel::Min => (
                        "Min",
                        channel_count_vars.get(&target_node_name).unwrap().clone(),
                    ),
                    ComponentValueChannel::Max => (
                        "Max",
                        channel_count_vars.get(&target_node_name).unwrap().clone(),
                    ),
                    ComponentValueChannel::Sum => (
                        "Sum",
                        channel_count_vars.get(&target_node_name).unwrap().clone(),
                    ),
                    ComponentValueChannel::Specific { channel_number } => {
                        ("Value", cpp::literal_int(*channel_number as i64))
                    }
                    ComponentValueChannel::Corresponding => ("Value", CHANNEL_LOOP_VAR.clone()),

                    /* Makes no sense in this context lol
                    ComponentValueChannel::ChannelCount => {
                    cpp::identifier(channel_count_varnames.get(target_node_name).unwrap())
                    }
                    */
                    _ => compile_error!("Unsupported component value channel {:?}", channel)?,
                };
                match node_vars.get(&target_node_name) {
                    None => compile_error!(
                        "No ValueNode variable for '{}' when needed",
                        &target_node_name
                    ),
                    // TODO: Separate methods when integer offset
                    // TODO: Separate methods when zero offset
                    Some(node_var) => Ok(cpp::methcall(
                        node_var.clone(),
                        &format!("getInterpolated{}", methinfix),
                        vec![
                            channel_expression,
                            ctx.togvm_expression_to_cpp(delay_samples_expression)?,
                        ],
                    )),
                }
            }
            _ => {
                compile_error!("Non-ComponentValue expression passed to component value Cppifier")
            }
        };
        let togvm_cpp_expression_context = TogvmCppExpressionContext {
            variables: &togvm_variable_cpp_expressions,
            functions: &togvm_function_cppables,
            component_value_cppifier: component_value_cppifier,
        };

        process_statement_groups.push(TRef::new(cpp::StatementGroup {
            statements: ordered_nodes
                .iter()
                .map(|onode| {
                    let node_name = &onode.node_name;
                    let node_varname = node_varnames.get(node_name).unwrap();
                    TRef::new(cpp::MethodCall {
                        object_expression: cpp::identifier(node_varname),
                        method_name: "step".to_string(),
                        template_argument_expressions: vec![],
                        argument_expressions: vec![],
                    }) as TRef<dyn cpp::Statement>
                })
                .collect(),
            spacing: 0,
        }));

        let mut calculation_statements: Vec<TRef<dyn cpp::Statement>> = vec![];
        for onode in &ordered_nodes {
            let node_name = &onode.node_name;
            let channel_count_varname = channel_count_varnames.get(node_name).unwrap();
            let node_varname = node_varnames.get(node_name).unwrap();
            let node_expr = cpp::identifier(node_varname);
            node_instance_vars.push(TRef::new(cpp::VariableDeclaration {
                variable_name: node_varname.clone(),
                variable_type: cpp::templated_type(
                    cpp::named_type("sg2100::ValueNode"),
                    vec![
                        cpp::type_expression(cpp::named_type("float")),
                        cpp::expression(
                            "rack::engine::PORT_MAX_CHANNELS /* TODO: only if needed */",
                        ),
                        cpp::literal_int(onode.max_delay_samples as i64 + 1),
                    ],
                ),
            }));

            let mut node_calculation_statements: Vec<TRef<dyn cpp::Statement>> = vec![];
            node_calculation_statements.push(TRef::new(cpp::VariableDeclarationWithSet {
                variable_name: channel_count_varname.to_string(),
                variable_type: cpp::named_type("size_t"),
                value_expression: match onode.value_node {
                    ValueNode::Generated {
                        channel_count_expression,
                        ..
                    } => togvm_cpp_expression_context
                        .togvm_expression_to_cpp(channel_count_expression)?,
                    ValueNode::Input {} => match inputishes.get(node_name) {
                        None => panic!("No inputish for {}", &node_name),
                        Some(VCVInputish::Input { vcv_input_expr, .. }) => {
                            TRef::new(cpp::MethodCall {
                                object_expression: vcv_input_expr.clone(),
                                method_name: "getChannels".to_string(),
                                template_argument_expressions: vec![],
                                argument_expressions: vec![],
                            })
                        }

                        Some(VCVInputish::Param { .. }) => cpp::literal_int(1),
                    },
                },
            }));

            let is_input_node: bool = match onode.value_node {
                ValueNode::Input {} => true,
                _ => false,
            };

            if is_input_node {
                // Really 'is input node that could possibly be disconnected i.e. have channelCount = 0'.
                // Don't need to do this for parameter nodes.
                node_calculation_statements.push(cpp::methcall_stmt(
                    node_expr.clone(),
                    "setChannelCountAndCurrentDefaultValue",
                    vec![
                        cpp::identifier(channel_count_varname),
                        cpp::literal_float32(0.0f32), // TODO: take component's default value, if it specifies one
                    ],
                ));
            } else {
                node_calculation_statements.push(cpp::methcall_stmt(
                    node_expr.clone(),
                    "setChannelCount",
                    vec![cpp::identifier(channel_count_varname)],
                ));
            }

            let value_expr: TRef<dyn cpp::Expression> = match onode.value_node {
                ValueNode::Input {} => match inputishes.get(node_name) {
                    None => panic!("No inputish for {}", &node_name),
                    Some(VCVInputish::Input {
                        vcv_input_expr,
                        signal_type,
                    }) => self.convert_from_input(
                        TRef::new(cpp::MethodCall {
                            object_expression: vcv_input_expr.clone(),
                            method_name: "getVoltage".to_string(),
                            template_argument_expressions: vec![],
                            argument_expressions: vec![CHANNEL_LOOP_VAR.clone()],
                        }),
                        signal_type,
                    ),
                    Some(VCVInputish::Param { vcv_param_expr }) => TRef::new(cpp::MethodCall {
                        object_expression: vcv_param_expr.clone(),
                        method_name: "getValue".to_string(),
                        template_argument_expressions: vec![],
                        argument_expressions: vec![],
                    }),
                },
                ValueNode::Generated {
                    value_expression, ..
                } => {
                    togvm_cpp_expression_context.togvm_expression_to_cpp(value_expression)?
                    //cpp::expression("0.0 /* TODO */")
                }
            };

            let channel_count_for_init_expression = cpp::identifier(channel_count_varname);
            node_calculation_statements.push(cpp_foreach_channel(
                channel_count_for_init_expression,
                TRef::new(cpp::MethodCall {
                    object_expression: node_expr,
                    method_name: "setCurrentValue".to_string(),
                    template_argument_expressions: vec![],
                    argument_expressions: vec![CHANNEL_LOOP_VAR.clone(), value_expr],
                }),
            ));
            calculation_statements.push(cpp::stmt_group(node_calculation_statements, 0));
        }
        process_statement_groups.push(cpp::stmt_group(calculation_statements, 1));

        //// Set output and lights

        let mut output_statements: Vec<TRef<dyn cpp::Statement>> = vec![];
        for component in &vcvmod.components {
            match &**component {
                DeviceComponent::Output {
                    name, signal_type, ..
                } => {
                    let node_name: &str = &output_value_node_names.get(name).unwrap();
                    let channel_count_varname = channel_count_varnames.get(node_name).unwrap();
                    let node_varname: &str = &node_varnames.get(node_name).unwrap();
                    let output_var = cpp::subscript(
                        cpp::identifier("outputs"),
                        cpp::identifier(component_number_names.get(name).unwrap()),
                    );
                    let channel_count_var = cpp::identifier(channel_count_varname);

                    output_statements.push(cpp::methcall_stmt(
                        output_var.clone(),
                        "setChannels",
                        vec![channel_count_var.clone()],
                    ));
                    output_statements.push(cpp_foreach_channel(
                        channel_count_var,
                        cpp::methcall_stmt(
                            output_var,
                            "setVoltage",
                            vec![
                                self.convert_to_output(
                                    cpp::methcall(
                                        cpp::identifier(node_varname),
                                        "getCurrentValue",
                                        vec![CHANNEL_LOOP_VAR.clone()],
                                    ),
                                    signal_type,
                                ),
                                CHANNEL_LOOP_VAR.clone(),
                            ],
                        ),
                    ));
                }
                DeviceComponent::Indicator { name, .. } => {
                    // TODO: Probably warn if a light node
                    // has more than one channel.
                    let value_node_name: &str = &indicator_value_node_names.get(name).unwrap();

                    let value_node_var = match node_vars.get(value_node_name) {
                        None => compile_error!(
                            "Hmm, no brightness node registered for {}",
                            &value_node_name
                        ),
                        Some(var) => Ok(var),
                    }?;
                    let light_var = cpp::subscript(
                        cpp::identifier("lights"),
                        cpp::identifier(component_number_names.get(name).unwrap()),
                    );
                    output_statements.push(cpp::methcall_stmt(
                        light_var,
                        "setBrightness",
                        vec![cpp::methcall(
                            value_node_var.clone(),
                            "getCurrentValue",
                            vec![cpp::literal_int(0)],
                        )],
                    ));
                }
                DeviceComponent::Input { .. } => {}
                DeviceComponent::Parameter { .. } => {}
                DeviceComponent::Buffer { .. } => {}
            }
        }
        process_statement_groups.push(cpp::stmt_group(output_statements, 0));

        let process_function_def = cpp::FunctionDefinition {
            function_name: "process".to_string(),
            return_type: VOID_TYPE.clone(),
            is_override: true,
            parameters: vec![cpp::VariableDeclaration {
                variable_name: "args".to_string(),
                variable_type: PROCESSARGS_CONST_REF_TYPE.clone(),
            }],
            statements: vec![cpp::stmt_group(process_statement_groups, 1)],
            ..Default::default()
        };

        //// End complicated stuff

        let class_name = self.new_identifier(&upper_camel_case(&class_name_suggestion));
        let class_def = cpp::ClassDefinition {
            metaclass_name: "class".to_string(),
            class_name: class_name.clone(),
            parents: vec![cpp::ClassParent {
                is_public: true,
                class_name: "Module".to_string(),
            }],
            members: vec![
                PUBLIC_MARKER.clone(),
                param_ids_enum,
                input_ids_enum,
                output_ids_enum,
                light_ids_enum,
                TRef::new(cpp::ClassDefinition {
                    metaclass_name: "struct".to_string(),
                    class_name: "ConstructionParams".to_string(),
                    parents: vec![],
                    members: vec![],
                }),
                cpp::stmt_group(node_instance_vars, 0),
                TRef::new(cpp::ConstructorDefinition {
                    class_name: class_name.clone(),
                    parameters: vec![cpp::VariableDeclaration {
                        variable_name: "params".to_string(),
                        variable_type: cpp::ref_type(cpp::const_type(cpp::named_type(
                            "ConstructionParams",
                        ))),
                    }],
                    initializers: vec![],
                    statements: vec![
                        TRef::new(cpp::FunctionCall {
                            function_expression: cpp::identifier("config"),
                            argument_expressions: vec![
                                cpp::identifier(&num_params_name),
                                cpp::identifier(&num_inputs_name),
                                cpp::identifier(&num_outputs_name),
                                cpp::identifier(&num_lights_name),
                            ],
                            ..Default::default()
                        }),
                        cpp::stmt_group(port_config_statements, 0),
                    ],
                }),
                TRef::new(process_function_def),
            ],
        };

        Ok(CppVcvModuleClass {
            component_number_names: component_number_names,
            class_definition: class_def,
        })
    }

    fn collect_widget_init_statements(
        &self,
        pos: &WidgetPosition,
        widget: &Widget,
        component_ids: &HashMap<String, TRef<dyn cpp::Expression>>,
        into: &mut Vec<TRef<dyn cpp::Statement>>,
    ) -> io::Result<()> {
        match widget {
            Widget::Decoration { class_name } => into.push(cpp::funcall_stmt(
                "addChild",
                vec![cpp::template_funcall(
                    "createWidgetCentered",
                    vec![cpp::identifier(
                        &component_to_cpp_class_name(class_name).unwrap(),
                    )],
                    vec![cpp::funcall(
                        "Vec",
                        vec![
                            cpp::literal_float32(pos.x),
                            cpp::literal_float32(pos.y),
                        ],
                    )],
                )],
            )),
            Widget::Label { class_name, text } => into.push(cpp::funcall_stmt(
                "addChild",
                vec![cpp::template_funcall(
                    "sg2100::vcv::createLabelCentered",
                    vec![cpp::identifier(
                        &component_to_cpp_class_name(class_name).unwrap(),
                    )],
                    vec![
                        cpp::funcall(
                            "Vec",
                            vec![
                                cpp::literal_float32(pos.x),
                                cpp::literal_float32(pos.y),
                            ],
                        ),
                        cpp::literal_string(&text),
                    ],
                )],
            )),
            Widget::Parameter { name, class_name } => into.push(cpp::funcall_stmt(
                "addParam",
                vec![cpp::template_funcall(
                    "createParamCentered",
                    vec![cpp::identifier(
                        &component_to_cpp_class_name(class_name).unwrap(),
                    )],
                    vec![
                        cpp::funcall(
                            "Vec",
                            vec![
                                cpp::literal_float32(pos.x),
                                cpp::literal_float32(pos.y),
                            ],
                        ),
                        cpp::identifier("module"),
                        get_in_map_or_error(name, component_ids, "component")?.clone(),
                    ],
                )],
            )),
            Widget::Input { name, class_name } => into.push(cpp::funcall_stmt(
                "addInput",
                vec![cpp::template_funcall(
                    "createInputCentered",
                    vec![cpp::identifier(
                        &component_to_cpp_class_name(class_name).unwrap(),
                    )],
                    vec![
                        cpp::funcall(
                            "Vec",
                            vec![
                                cpp::literal_float32(pos.x),
                                cpp::literal_float32(pos.y),
                            ],
                        ),
                        cpp::identifier("module"),
                        get_in_map_or_error(name, component_ids, "component")?.clone(),
                    ],
                )],
            )),
            Widget::Output { name, class_name } => into.push(cpp::funcall_stmt(
                "addOutput",
                vec![cpp::template_funcall(
                    "createOutputCentered",
                    vec![cpp::identifier(
                        &component_to_cpp_class_name(class_name).unwrap(),
                    )],
                    vec![
                        cpp::funcall(
                            "Vec",
                            vec![
                                cpp::literal_float32(pos.x),
                                cpp::literal_float32(pos.y),
                            ],
                        ),
                        cpp::identifier("module"),
                        get_in_map_or_error(name, component_ids, "component")?.clone(),
                    ],
                )],
            )),
            Widget::Light { name, class_name } => into.push(cpp::funcall_stmt(
                "addChild",
                vec![cpp::template_funcall(
                    "createLightCentered",
                    vec![cpp::identifier(
                        &component_to_cpp_class_name(class_name).unwrap(),
                    )],
                    vec![
                        cpp::funcall(
                            "Vec",
                            vec![
                                cpp::literal_float32(pos.x),
                                cpp::literal_float32(pos.y),
                            ],
                        ),
                        cpp::identifier("module"),
                        get_in_map_or_error(name, component_ids, "component")?.clone(),
                    ],
                )],
            )),
            Widget::Panel { widgets, .. } => {
                for w in widgets {
                    self.collect_widget_init_statements(
                        &(pos + &w.position),
                        &w.widget,
                        component_ids,
                        into,
                    )?;
                }
            }
        }
        Ok(())
    }

    pub fn widget_to_vcv_cpp(
        &mut self,
        widget: &Widget,
        // Idea for future: We cooooould maybe pass component name => numbers
        // in a std::map<string, size_t> in the parameters!
        // When we wouldn't need module_class, here.
        component_ids: &HashMap<String, TRef<dyn cpp::Expression>>,
        class_name_suggestion: &str,
    ) -> io::Result<cpp::ClassDefinition> {
        let bounds: &WidgetBounds = match widget {
            Widget::Panel { bounds, .. } => Ok(bounds),
            _ => compile_error!(
                "Top-level widget must be a panel so we can derive its bounds; got a {}",
                widget.type_name()
            ),
        }?;
        let default_color = 0xFF99CCB2;
        let color: u32 = match widget {
            Widget::Panel {
                surface_texture, ..
            } => {
                match &**surface_texture {
                    SurfaceTexture::BasicColor { argb_color } => {
                        //println!("Root widget specifies a BasicColor {{ argb_color: {} }}", *argb_color);
                        *argb_color
                    }
                    _ => {
                        //println!("Root widget specifies texture that's not a BasicColor; using default color");
                        default_color
                    }
                }
            }
            _ => {
                //println!("Root widget's not a panel; using default color");
                default_color
            }
        };

        let mut init_statements: Vec<TRef<dyn cpp::Statement>> = vec![];
        init_statements.push(cpp::funcall_stmt(
            "setModule",
            vec![cpp::identifier("module")],
        ));
        init_statements.push(cpp::funcall_stmt(
            "setPanel",
            vec![
                // sg2100::vcv::makeBlankPanelSvg(90, 380, sg2100::vcv::nsvg::encodeArgb(opacity, 0.30, 0.15, 0.15))
                cpp::funcall(
                    "sg2100::vcv::makeBlankPanelSvg",
                    vec![
                        cpp::literal_float32(bounds.size().x),
                        cpp::literal_float32(bounds.size().y),
                        cpp::funcall(
                            "sg2100::vcv::nsvg::encodeArgb",
                            vec![cpp::literal_int(color.into())],
                        ),
                    ],
                ),
            ],
        ));

        // VCV Rack expects panels' top-left corner to be at 0,0.
        // In order to make it so, just shift everything so that the panel bounds' actual top-left coordinate
        // ends up at 0,0:

        let shift = bounds.top_left().scale(-1f64);

        self.collect_widget_init_statements(&shift, widget, &component_ids, &mut init_statements)?;

        let class_name = self
            .new_identifier(&upper_camel_case(class_name_suggestion))
            .to_string();

        Ok(cpp::ClassDefinition {
            metaclass_name: "class".to_string(),
            class_name: class_name.clone(),
            parents: vec![cpp::ClassParent {
                is_public: true,
                class_name: "ModuleWidget".to_string(),
            }],
            members: vec![
                PUBLIC_MARKER.clone(),
                TRef::new(cpp::ClassDefinition {
                    metaclass_name: "struct".to_string(),
                    class_name: "ConstructionParams".to_string(),
                    parents: vec![],
                    members: vec![],
                }),
                TRef::new(cpp::ConstructorDefinition {
                    class_name: class_name.clone(),
                    parameters: vec![
                        cpp::VariableDeclaration {
                            variable_name: "module".to_string(),
                            variable_type: cpp::ptr_type(cpp::named_type("Module")),
                        },
                        cpp::VariableDeclaration {
                            variable_name: "params".to_string(),
                            variable_type: cpp::ref_type(cpp::const_type(cpp::named_type(
                                "ConstructionParams",
                            ))),
                        },
                    ],
                    initializers: vec![],
                    statements: init_statements,
                }),
            ],
        })
    }

    fn generate_plugin_cpp(&mut self, plugin: &Plugin) -> io::Result<TRef<dyn cpp::Statement>> {
        let mut module_class_names = HashMap::<String, String>::new();
        let mut module_component_ids =
            HashMap::<String, HashMap<String, TRef<dyn cpp::Expression>>>::new();

        let mut classes: Vec<TRef<dyn cpp::Statement>> = vec![];

        let includes: Vec<TRef<dyn cpp::Statement>> = vec![
            // cpp::angled_include("algorithm"), // C++17 has clamp, but VCV uses C++11
            cpp::angled_include("rack.hpp"),
            cpp::angled_include("sg2100/constants.hpp"),
            cpp::angled_include("sg2100/math.hpp"),
            cpp::angled_include("sg2100/ValueNode.hpp"),
            cpp::angled_include("sg2100/vcv/createvcvmodel.hpp"),
            cpp::angled_include("sg2100/vcv/decor.hpp"),
            cpp::angled_include("sg2100/vcv/PortFrame.hpp"),
            cpp::angled_include("sg2100/vcv/helpers.hpp"),
            cpp::angled_include("sg2100/vcv/nsvg.hpp"),
        ];

        let mut plugin_init_statements: Vec<TRef<dyn cpp::Statement>> =
            vec![TRef::new(cpp::VariableSet {
                variable_name: "pluginInstance".to_string(),
                value_expression: cpp::identifier("p"),
            })];

        for (k, device) in &plugin.devices {
            let module_compiled = self.vcv_module_config_to_cpp(device, &k)?;
            let module_class_name = module_compiled.class_definition.class_name.clone();

            let mut component_ids = HashMap::<String, TRef<dyn cpp::Expression>>::new();
            for (name, number_name) in &module_compiled.component_number_names {
                component_ids.insert(
                    name.clone(),
                    cpp::identifier(&format!("{}::{}", &module_class_name, number_name)),
                );
            }

            module_class_names.insert(k.clone(), module_class_name);
            classes.push(TRef::new(module_compiled.class_definition));
            module_component_ids.insert(k.clone(), component_ids);
        }

        // Could create 1-1 widget to widget class
        // and parameterize them, but who cares.
        // Easier to just generate one per model for now.

        for (model_slug, mode) in &plugin.models {
            // TODO: Proper handling of missing keys and
            // return an Err instead of panicing
            let panel = plugin.panels.get(&mode.panel_key).unwrap();
            let module_class_name = module_class_names.get(&mode.device_key).unwrap();
            let module_component_ids = module_component_ids.get(&mode.device_key).unwrap();

            let widget_compiled =
                self.widget_to_vcv_cpp(&panel, &module_component_ids, "some widget")?;

            plugin_init_statements.push(TRef::new(cpp::FunctionCall {
                function_expression: cpp::expression("p->addModel"),
                argument_expressions: vec![TRef::new(cpp::FunctionCall {
                    function_expression: cpp::expression("sg2100::vcv::createVcvModel"),
                    template_argument_expressions: vec![
                        cpp::identifier(&module_class_name),
                        cpp::identifier(&widget_compiled.class_name),
                    ],
                    argument_expressions: vec![
                        cpp::literal_string(&model_slug),
                        TRef::new(cpp::StructInitializer {
                            value_expressions: vec![],
                        }),
                        TRef::new(cpp::StructInitializer {
                            value_expressions: vec![],
                        }),
                    ],
                })],
                ..Default::default()
            }));

            classes.push(TRef::new(widget_compiled));
        }

        let plugin_instance_global = cpp::VariableDeclaration {
            variable_name: "pluginInstance".to_string(),
            variable_type: PLUGIN_POINTER_TYPE.clone(),
        };

        let plugin_init_function = cpp::FunctionDefinition {
            function_name: "init".to_string(),
            return_type: VOID_TYPE.clone(),
            parameters: vec![cpp::VariableDeclaration {
                variable_name: "p".to_string(),
                variable_type: PLUGIN_POINTER_TYPE.clone(),
            }],
            statements: plugin_init_statements,
            ..Default::default()
        };

        let mut statements: Vec<TRef<dyn cpp::Statement>> = vec![];
        statements.push(cpp::stmt_group(includes, 0));
        statements.push(cpp::stmt_group(
            vec![
                cpp::line_comment("Would actually prefer not to use namespace rack,"),
                cpp::line_comment("but that's how the example was written,"),
                cpp::line_comment(
                    "and we're stuck with it until I go through and qualify all the names",
                ),
                cpp::statement("using namespace rack;"),
            ],
            0,
        ));
        statements.append(&mut classes);
        statements.push(TRef::new(plugin_instance_global));
        statements.push(TRef::new(plugin_init_function));

        Ok(cpp::stmt_group(statements, 1))
    }

    fn new() -> Self {
        Self {
            used_identifiers: HashSet::new(),
        }
    }
}

pub fn generate_plugin_cpp(plugin: &Plugin) -> io::Result<TRef<dyn cpp::Statement>> {
    VcvPluginCppifier::new().generate_plugin_cpp(plugin)
}

use crate::codegen::json::{JsonWritable, JsonWriter};

#[derive(Clone, Copy)]
pub struct PluginGenerationOptions {
    pub vcv_major_version: u32,
}
struct PluginMetadata {
    plugin: TRef<Plugin>,
    options: PluginGenerationOptions,
}
impl JsonWritable for PluginMetadata {
    fn emit(&self, writer: &mut dyn JsonWriter) -> io::Result<()> {
        let version: PartialVcvPluginVersion = self.plugin.version.ok_or_else(|| {
            io::Error::new(
                io::ErrorKind::Other,
                "plugin must, but does not, specify version",
            )
        })?;

        writer.open_object()?;
        writer.emit_kv_str("slug", &self.plugin.slug)?;
        writer.emit_kv_str(
            "version",
            version
                .for_vcv_major_version(self.options.vcv_major_version)
                .to_string()
                .as_str(),
        )?;
        writer.emit_kv_str(
            "name",
            match &self.plugin.title {
                Some(title) => title.clone(),
                None => format!("{} name", &self.plugin.slug),
            }
            .as_str(),
        )?;
        writer.emit_kv_str(
            "brand",
            match &self.plugin.brand_name {
                Some(brand_name) => brand_name.as_str(),
                None => "SG2100-DefaultBrand",
            },
        )?;
        if let Some(desc) = &self.plugin.description {
            writer.emit_kv_str("description", desc.as_str())?;
        }
        writer.emit_key("modules")?;
        writer.open_list()?;
        for (modslug, model) in &self.plugin.models {
            writer.open_object()?;
            writer.emit_kv_str("slug", &modslug)?;
            writer.emit_kv_str(
                "name",
                match &model.title {
                    Some(title) => title.clone(),
                    None => format!("{} name", &modslug),
                }
                .as_str(),
            )?;
            if let Some(desc) = &model.description {
                writer.emit_kv_str("description", desc.as_str())?;
            }
            writer.close_object()?;
        }
        writer.close_list()?;
        writer.close_object()?;
        Ok(())
    }
}

pub fn generate_plugin_json(
    plugin: TRef<Plugin>,
    opts: &PluginGenerationOptions,
) -> io::Result<Box<dyn JsonWritable>> {
    Ok(Box::new(PluginMetadata {
        plugin: plugin,
        options: *opts,
    }))
}
