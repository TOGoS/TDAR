use crate::util::TRef;
use core::fmt;

#[derive(Debug, Copy, Clone, Eq, PartialEq)]
pub enum ComponentValueChannel {
    ChannelCount,
    Corresponding,
    Min,
    Max,
    Specific { channel_number: u32 },
    Sum,
    Average,
}
impl ComponentValueChannel {
    pub fn parse(name: &str) -> ComponentValueChannel {
        match name {
            "nchannels" => ComponentValueChannel::ChannelCount,
            "corresponding" => ComponentValueChannel::Corresponding,
            "first" => ComponentValueChannel::Specific { channel_number: 0 },
            "sum" => ComponentValueChannel::Sum,
            "average" => ComponentValueChannel::Average,
            "min" => ComponentValueChannel::Min,
            "max" => ComponentValueChannel::Max,
            _ => panic!("Unrecognized component value channel {}", name),
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub struct ConditionalExpression {
    pub condition_expression: TRef<Expression>,
    pub value_expression: TRef<Expression>,
}

#[derive(Debug, Clone, PartialEq)]
pub enum Expression {
    LiteralFloat {
        literal_value: f64,
    },
    LiteralString {
        literal_value: String,
    },
    // Temporary:
    Variable {
        variable_name: TRef<String>,
    },
    FunctionApplication {
        function_expression: TRef<Expression>,
        argument_expressions: Vec<TRef<Expression>>,
    },
    IfElseChain {
        conditionals: Vec<ConditionalExpression>,
        default_value_expression: TRef<Expression>,
    },
    ComponentValue {
        component_name: String,
        attribute_name: String,
        channel: ComponentValueChannel,
        delay_samples_expression: TRef<Expression>,
    },
}
impl Expression {
    pub fn type_name(&self) -> &str {
        match self {
            Expression::ComponentValue { .. } => "ComponentValue",
            Expression::FunctionApplication { .. } => "FunctionApplication",
            Expression::IfElseChain { .. } => "IfElseChain",
            Expression::LiteralFloat { .. } => "LiteralFloat",
            Expression::LiteralString { .. } => "LiteralString",
            Expression::Variable { .. } => "Variable",
        }
    }
    pub fn litfloat(value: f64) -> TRef<Expression> {
        TRef::new(Expression::LiteralFloat {
            literal_value: value,
        })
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

pub const FN_COMPONENT_VALUE: &str = "http://ns.nuke24.net/SynthGen2100/Functions/ComponentValue"; // (componentName attributeName  -- value)

use regex::Regex;

impl Expression {
    pub fn parse(varname: &str) -> Option<TRef<Expression>> {
        lazy_static! {
            static ref CV_REGEX: Regex = Regex::new(r"(?x) ^component : ([0-9a-zA-Z+-]+) \. ([0-9a-zA-Z+-]+?) (?:\. (nchannels|corresponding|first|min|max|sum|average))? (?:\. (current|previous))? $").unwrap();
        }
        return match CV_REGEX.captures(varname) {
            None => None,
            Some(cap) => Some(TRef::new(Expression::ComponentValue {
                component_name: cap.get(1).unwrap().as_str().to_string(),
                attribute_name: cap.get(2).unwrap().as_str().to_string(),
                channel: cap
                    .get(3)
                    .map(|m| ComponentValueChannel::parse(m.as_str()))
                    .unwrap_or(ComponentValueChannel::Corresponding),
                delay_samples_expression: cap
                    .get(4)
                    .map(|m| {
                        if m.as_str() == "previous" {
                            Expression::litfloat(1.0)
                        } else {
                            Expression::litfloat(0.0)
                        }
                    })
                    .unwrap_or(Expression::litfloat(0.0)),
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
                delay_samples_expression,
            } => {
                assert_eq!(component_name, "gate");
                assert_eq!(attribute_name, "value");
                assert_eq!(channel, &ComponentValueChannel::Corresponding);
                assert_eq!(delay_samples_expression, &Expression::litfloat(0.0));
                true
            }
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
                delay_samples_expression,
            } => {
                assert_eq!(component_name, "gate");
                assert_eq!(attribute_name, "value");
                assert_eq!(channel, &ComponentValueChannel::Corresponding);
                assert_eq!(delay_samples_expression, &Expression::litfloat(1.0));
                true
            }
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
                delay_samples_expression,
            } => {
                assert_eq!(component_name, "gate");
                assert_eq!(attribute_name, "value");
                assert_eq!(channel, &ComponentValueChannel::Sum);
                assert_eq!(delay_samples_expression, &Expression::litfloat(0.0));
                true
            }
            _ => false,
        });
    }

    #[test]
    fn test_parse_component_gate_value_count_current() {
        let parsed_opt = Expression::parse("component:gate.value.nchannels");
        assert!(parsed_opt.is_some());
        assert!(match &*parsed_opt.unwrap() {
            Expression::ComponentValue {
                component_name,
                attribute_name,
                channel,
                delay_samples_expression,
            } => {
                assert_eq!(component_name, "gate");
                assert_eq!(attribute_name, "value");
                assert_eq!(channel, &ComponentValueChannel::ChannelCount);
                assert_eq!(delay_samples_expression, &Expression::litfloat(0.0));
                true
            }
            _ => false,
        });
    }
}
