use crate::expression::{ComponentValueChannel, Expression};
use crate::util::{GenericResult, TRef};
use regex::Regex;
use std::error::Error;
use std::fmt;

#[derive(Debug, Clone)]
pub enum ParseError {
    SyntaxError { source: crate::sexp::ParseError },
    Generic { text: String },
}
impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ParseError::SyntaxError { source } => write!(f, "Syntax error: {}", source),
            ParseError::Generic { text } => write!(f, "{}", text),
        }
    }
}
impl Error for ParseError {
    fn source(&self) -> Option<&(dyn Error + 'static)> {
        match self {
            ParseError::SyntaxError { source } => Some(source),
            ParseError::Generic { .. } => None,
        }
    }
}

fn generic_parse_error<V>(text: String) -> GenericResult<V> {
    Err(Box::new(ParseError::Generic { text: text }))
}

macro_rules! parse_error {
    ($string:expr) => (generic_parse_error($string.to_string()));
    ($format:expr, $($y:expr),+) => (generic_parse_error(format!($format, $($y),+)));
}

pub fn parse_expression_from_string(varname: &str) -> GenericResult<TRef<Expression>> {
    lazy_static! {
        static ref CV_REGEX: Regex = Regex::new(r"(?x) ^component : ([0-9a-zA-Z+-]+) \. ([0-9a-zA-Z+-]+?) (?:\. (count|corresponding|first|min|max|sum|average))? (?:\. (current|previous))? $").unwrap();
    }
    return match CV_REGEX.captures(varname) {
        None => parse_error!("Unrecognized expression syntax: {}", varname),
        Some(cap) => Ok(TRef::new(Expression::ComponentValue {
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

#[cfg(test)]
mod test {
    use super::parse_expression_from_string as parse_expr;
    use super::*;

    #[test]
    fn test_parse_komponent_gate_value() {
        let parsed_opt = parse_expr("komponent:gate.value");
        assert!(parsed_opt.is_err());
    }

    #[test]
    fn test_parse_component_gate_value() {
        let parsed_opt = parse_expr("component:gate.value");
        assert!(parsed_opt.is_ok());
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
        let parsed_opt = parse_expr("component:gate.value.corresponding.previous");
        assert!(parsed_opt.is_ok());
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
        let parsed_opt = parse_expr("component:gate.value.sum.current");
        assert!(parsed_opt.is_ok());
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
        let parsed_opt = parse_expr("component:gate.value.count");
        assert!(parsed_opt.is_ok());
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
