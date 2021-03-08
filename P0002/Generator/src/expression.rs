use crate::util::TRef;
use core::fmt;

#[derive(Debug, Copy, Clone, Eq, PartialEq)]
pub enum ComponentValueChannel {
    Corresponding,
    Specific { channel_number: u32 },
    Sum,
    Average,
}
impl ComponentValueChannel {
    pub fn parse(name: &str) -> ComponentValueChannel {
        match name {
            "corresponding" => ComponentValueChannel::Corresponding,
            "first" => ComponentValueChannel::Specific { channel_number: 0 },
            "sum" => ComponentValueChannel::Sum,
            "average" => ComponentValueChannel::Average,
            _ => panic!("Unrecognized component value channel {}", name),
        }
    }
}

#[derive(Debug, Copy, Clone, Eq, PartialEq)]
pub enum ComponentValueTime {
    Current,
    PreviousSample,
}
impl ComponentValueTime {
    pub fn parse(name: &str) -> ComponentValueTime {
        match name {
            "current" => ComponentValueTime::Current,
            "previous" => ComponentValueTime::PreviousSample,
            _ => panic!("Unrecognized component value time {}", name),
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum Expression {
    LiteralFloat {
        literal_value: f64,
    },
    // Temporary:
    Variable {
        variable_name: TRef<String>,
    },
    FunctionApplication {
        function_expression: TRef<Expression>,
        argument_expressions: Vec<TRef<Expression>>,
    },
    ComponentValue {
        component_name: String,
        attribute_name: String,
        channel: ComponentValueChannel,
        time: ComponentValueTime,
    },
    DelayValue {
        component_name: String,
        delay_expression: TRef<Expression>,
    },
}
impl Expression {
    pub fn type_name(&self) -> &str {
        match self {
            Expression::LiteralFloat { .. } => "LiteralFloat",
            Expression::Variable { .. } => "Variable",
            Expression::FunctionApplication { .. } => "FunctionApplication",
            Expression::ComponentValue { .. } => "ComponentValue",
            Expression::DelayValue { .. } => "DelayValue",
        }
    }
}
impl fmt::Display for Expression {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        /*
        match self {
            LiteralFloat { literal_value } => { write!(f, "{:.6}", *literal_value) }
        }
         */
        write!(f, "{:?}", self)
    }
}

pub const FN_COMPONENT_VALUE: &str = "http://ns.nuke24.net/SynthGen2100/Functions/ComponentValue"; // (component -- value)
pub const FN_DELAY_VALUE: &str = "http://ns.nuke24.net/SynthGen2100/Functions/DelayValue"; // (component delay-time-seconds -- value)

use regex::Regex;

impl Expression {
    fn parse(varname: &str) -> Option<TRef<Expression>> {
        lazy_static! {
            static ref cv_regex: Regex = Regex::new(r"(?x) ^component : ([0-9a-zA-Z+-]+) \. ([0-9a-zA-Z+-]+) (?:\. (corresponding|first|sum|average))? (?:\. (current|previous))? $").unwrap();
        }
        return match cv_regex.captures(varname) {
            None => None,
            Some(cap) => Some(TRef::new(Expression::ComponentValue {
                component_name: cap.get(1).unwrap().as_str().to_string(),
                attribute_name: cap.get(2).unwrap().as_str().to_string(),
                channel: cap
                    .get(3)
                    .map(|m| ComponentValueChannel::parse(m.as_str()))
                    .unwrap_or(ComponentValueChannel::Corresponding),
                time: cap
                    .get(4)
                    .map(|m| ComponentValueTime::parse(m.as_str()))
                    .unwrap_or(ComponentValueTime::Current),
            })),
        };
    }
}

#[cfg(test)]
mod test {
    use super::*;

    #[test]
    fn test_parse_komponent_gate_value() {
        let parsed_opt = Expression::parse("komponent:gate.value");
        assert!(parsed_opt.is_none());
    }

    #[test]
    fn test_parse_component_gate_value() {
        let parsed_opt = Expression::parse("component:gate.value");
        assert!(parsed_opt.is_some());
        assert!(match &*parsed_opt.unwrap() {
            Expression::ComponentValue {
                component_name,
                attribute_name,
                channel,
                time,
            } => {
                assert_eq!(component_name, "gate");
                assert_eq!(attribute_name, "value");
                assert_eq!(channel, &ComponentValueChannel::Corresponding);
                assert_eq!(time, &ComponentValueTime::Current);
                true
            },
            _ => false,
        })
    }

    #[test]
    fn test_parse_component_gate_value_previous() {
        let parsed_opt = Expression::parse("component:gate.value.corresponding.previous");
        assert!(parsed_opt.is_some());
	assert!(match &*parsed_opt.unwrap() {
            Expression::ComponentValue {
                component_name,
                attribute_name,
                channel,
                time,
            } => {
                assert_eq!(component_name, "gate");
                assert_eq!(attribute_name, "value");
                assert_eq!(channel, &ComponentValueChannel::Corresponding);
                assert_eq!(time, &ComponentValueTime::PreviousSample);
		true
	    },
	    _ => false,

	});
    }

    #[test]
    fn test_parse_component_gate_value_sum_current() {
        let parsed_opt = Expression::parse("component:gate.value.sum.current");
        assert!(parsed_opt.is_some());
	assert!(match &*parsed_opt.unwrap() {
            Expression::ComponentValue {
                component_name,
                attribute_name,
                channel,
                time,
            } => {
                assert_eq!(component_name, "gate");
                assert_eq!(attribute_name, "value");
                assert_eq!(channel, &ComponentValueChannel::Sum);
                assert_eq!(time, &ComponentValueTime::Current);
		true
	    },
	    _ => false,

	});
    }
}
