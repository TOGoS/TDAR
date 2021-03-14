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
pub struct VCVModuleParam {}
pub struct VCVModuleInput {}
pub struct VCVModuleOutput {}
pub struct VCVModuleLight {}
/** Input to our plugin generator */
pub struct VCVModuleClass {
    // For namespacing purposes, inputs, outputs, etc
    // are considered components.
    pub params: HashMap<String, VCVModuleParam>,
    pub inputs: HashMap<String, VCVModuleInput>,
    pub outputs: HashMap<String, VCVModuleOutput>,
    pub lights: HashMap<String, VCVModuleLight>,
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
    Input {
        name: String,
    },
    Output {
        name: String,
    },
    Param {
        name: String,
    },
    Light {
        name: String,
    },
    Panel {
        // i.e. location of bottom-right corner
        size: WidgetPosition,
        svg_path: String,
        children: Vec<PlacedWidget>,
    },
}

pub struct ModuleWidgetClass {
    pub panel_widget: TRef<Widget>,
}
