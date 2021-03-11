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
pub struct VCVModuleOutput {
    // Node name is implied!
    //pub value_node_name: String
}
pub struct VCVModuleLight {
    // Node name is implied!
    //pub value_node_name: String
}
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

pub fn component_attribute_node_name(cn:&str, an:&str) -> String {
    format!("{}.{}", cn, an)
}
