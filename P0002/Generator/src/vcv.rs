use crate::expression::Expression;
use crate::util::TRef;
use std::collections::HashMap;

// Representatiuon of module insides
// in a way that can be turned into VCV module source.

pub struct ValueNode {
    pub channel_count_expression: TRef<Expression>,
    pub new_value_expression: TRef<Expression>,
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
    pub value_nodes: HashMap<String, ValueNode>,
}
