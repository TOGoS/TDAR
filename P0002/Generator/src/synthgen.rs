use crate::expression::Expression;
use crate::util::TRef;

enum Component {
    AnalogInput {
        name: String,
    },
    BinaryInput {
        name: String,
    },
    LineInput {
	name: String,
    },
    AnalogOutput {
        name: String,
        value_expression: TRef<Expression>,
    },
    BinaryOutput {
	name: String,
        value_expression: TRef<Expression>,
    },
    LineOutput {
	name: String,
        value_expression: TRef<Expression>,
    },
    // Parameters / indicators
    // are similar to inputs/outputs,
    // but can only be accessed through the device's panel / UI.
    // Some systems (e.g. VCV Rack) make a distinction at the device level.
    AnalogParameter {
        name: String,
	min_value: f64,
	max_value: f64,
	default_value: f64,
	title: String,
	unit_title: String,
    },
    AnalogIndicator {
        name: String,
    },
    DelayBuffer {
        name: String,
        value_expression: TRef<Expression>,
    },
}

pub const FN_COMPONENT_VALUE: &str = "http://ns.nuke24.net/SynthGen2100/Functions/ComponentValue"; // (component -- value)
pub const FN_DELAY_VALUE: &str = "http://ns.nuke24.net/SynthGen2100/Functions/DelayValue"; // (component delay-time-seconds -- value)
