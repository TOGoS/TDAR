use super::expression::Expression;
use crate::util::TRef;

#[derive(Debug)]
pub enum DeviceComponent {
    /// Single-channel user-facing input
    Parameter {
        name: String,
        title: Option<String>,
        unit_postfix: Option<String>,
        // Q: What about non-numeric parameters, huh?
        // A: We'll cross that bridge when we get to it.
        min_value: f64,
        max_value: f64,
        default_value: f64,
    },
    /// Multichannel audio-rate input
    Input { name: String },
    /// Multichannel internal buffer,
    /// identical in function to an output but not exposed
    /// outside the device
    Buffer {
        name: String,
        channel_count_expression: TRef<Expression>,
        value_expression: TRef<Expression>,
    },
    /// Multichannel audio-rate output
    Output {
        name: String,
        channel_count_expression: TRef<Expression>,
        value_expression: TRef<Expression>,
    },
    /// Single-channel user-facing output
    Indicator {
        name: String,
        value_expression: TRef<Expression>,
    },
}

/// Defines the behavior of a processing machine.
/// Operates in the world of signals.
/// Has no physics or presence in the UI on its own.
#[derive(Debug)]
pub struct DevicePrototype {
    pub description: Option<String>,
    pub components: Vec<TRef<DeviceComponent>>,
}
