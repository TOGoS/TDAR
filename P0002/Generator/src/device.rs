use crate::expression::Expression;
use crate::util::TRef;

// Good reading: https://vcvrack.com/manual/VoltageStandards#polyphony

pub enum SignalType {
    Analog,
    Binary,
    Packet,
}

pub enum SignalRole {
    Audio,
    Gate,
    Trigger,
    VoltPerOctave,
    // Roles that are actually not roles,
    // but just imply a type:
    Numeric,
    Binary,
    Packet,
}

// Polyphony:
// If an input is poly, it has multiple channels.
// If an output is poly, it can generate multiple channels.
// Expressions in poly components, when referring to values in other poly components,
// will automatically refer to the value of the corresponding channel.
// i.e. component:whatever.value = component:whatever.value.corresponding
// A monophonic expression referencing a poly component?
// Well, maybe it should have to specify component:whatever.value.sum or component:whatever.value.first

pub enum Component {
    Input {
        name: String,
        signal_role: SignalRole,
        is_primary: bool, // Needed for polyphony channel count in VCV Rack
        is_poly: bool,
    },
    Output {
        name: String,
        signal_role: SignalRole,
        value_expression: TRef<Expression>,
        is_poly: bool,
    },
    DelayBuffer {
        name: String,
        value_expression: TRef<Expression>,
        is_poly: bool,
    },
    TimeKeeper {
        name: String,
        reset_expression: TRef<Expression>,
        is_poly: bool,
    },
    // Parameters / indicators
    // are similar to inputs/outputs,
    // but can only be accessed through the device's panel / UI,
    // and cannot be polyphonic.
    // Some systems (e.g. VCV Rack) make a distinction at the device level.
    AnalogParameter {
        name: String,
        min_value: f64,
        max_value: f64,
        default_value: f64,
        title: String,
        unit_title: String,
    },
    Indicator {
        name: String,
    },
}

pub struct Device {
    pub components: Vec<Component>,
}
