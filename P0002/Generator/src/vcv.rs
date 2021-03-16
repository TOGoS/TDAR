use crate::expression::Expression;
use crate::util::TRef;
use std::collections::HashMap;

// Representatiuon of module insides
// in a way that can be turned into VCV module source.

pub enum ValueNode {
    Input {
        // Value and channel count come directly from
    // an input or parameter component
    // Name is implied based on the node name!
    //component_name: String,
    //attribute_name: String,
    },
    Generated {
        channel_count_expression: TRef<Expression>,
        new_value_expression: TRef<Expression>,
    },
}
pub struct ModuleParam {}
pub struct ModuleInput {}
pub struct ModuleOutput {}
pub struct ModuleLight {}
/** Input to our plugin generator */
pub struct ModuleClass {
    // For namespacing purposes, inputs, outputs, etc
    // are considered components.
    pub params: HashMap<String, ModuleParam>,
    pub inputs: HashMap<String, ModuleInput>,
    pub outputs: HashMap<String, ModuleOutput>,
    pub lights: HashMap<String, ModuleLight>,
    // All value nodes, including those representing inputs and outputs
    // Names should be of the form component_name "." attribute_name,
    // e.g. "out0.value" or "someparam.value"
    pub value_nodes: HashMap<String, ValueNode>,
}

pub fn component_attribute_node_name(cn: &str, an: &str) -> String {
    format!("{}.{}", cn, an)
}

//// Widget stuff

pub struct WidgetPosition {
    pub x: f32,
    pub y: f32,
}
pub struct PlacedWidget {
    pub position: WidgetPosition,
    pub widget: TRef<Widget>,
}

/** Keep things simple for starters! */
pub enum Widget {
    Screw {},
    Input { name: String },
    Output { name: String },
    Param { name: String },
    Light { name: String },
}

pub struct ModuleWidgetClass {
    pub size: WidgetPosition,
    pub panel_svg_path: String,
    pub widgets: Vec<PlacedWidget>,
}

pub struct Model {
    pub module_class_key: String,
    pub widget_class_key: String,
}

pub struct Plugin {
    pub slug: String,
    // Keys will be used as suggested class names
    pub module_classes: HashMap<String, ModuleClass>,
    pub module_widget_classes: HashMap<String, ModuleWidgetClass>,
    // Key is slug
    pub models: HashMap<String, Model>,
}
