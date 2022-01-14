use super::expression::Expression;
use crate::util::TRef;

#[derive(Debug, Clone, Copy)]
pub enum SignalType {
    /// Normal range -1 to +1
    UnitBipolarCv,
    /// Normal range -0.5 to +0.5
    HalfUnitBipolarCv,
    /// 0 to 1
    UnitUnipolarCv,
    /// Use for audio signals where -1 to 1
    /// is intended to fully saturate the output.
    /// In VCV Rack -1 to 1 is mapped to -10V to +10V.
    FullySaturatedAudio,
    /// Use for signals that could be audio or bipolar CV,
    /// with the normal range being -1 to 1.
    /// In VCV Rack -1 to 1 is mapped to -5V to +5V.
    AudioOrBipolarCv,
    /// 0 = C4 = 261.6256 Hz, -1 = C3, +1 = C5, etc
    UnitPerOctave,
    /// Do no conversion; number is set directly by the user
    Unitless,
}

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
    Input {
        name: String,
        title: Option<String>,
        signal_type: SignalType,
    },
    /// Multichannel internal buffer,
    /// identical in function to an output but not exposed
    /// outside the device
    Buffer {
        name: String,
        title: Option<String>,
        channel_count_expression: TRef<Expression>,
        value_expression: TRef<Expression>,
    },
    /// Multichannel audio-rate output
    Output {
        name: String,
        title: Option<String>,
        channel_count_expression: TRef<Expression>,
        value_expression: TRef<Expression>,
        signal_type: SignalType,
    },
    /// Single-channel user-facing output
    Indicator {
        name: String,
        title: Option<String>,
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
