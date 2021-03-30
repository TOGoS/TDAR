use super::expression::Expression;
use crate::util::TRef;

#[derive(Debug)]
pub enum DeviceComponent {
    /// Single-channel user-facing input
    Param { name: String },
    /// Multichannel audio-rate input
    Input { name: String },
    /// Multichannel internal buffer,
    /// identical in function to an output but not exposed
    /// outside the device
    InternalBuffer {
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
    Light {
        name: String,
        brightness_expression: TRef<Expression>,
    },
}

/// Defines the behavior of a processing machine.
/// Operates in the world of signals.
/// Has no physics or presence in the UI on its own.
#[derive(Debug)]
pub struct DevicePrototype {
    pub description: String,
    pub components: Vec<TRef<DeviceComponent>>,
}
