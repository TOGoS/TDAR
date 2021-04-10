use crate::expressions as ex;
use crate::model::expression::{ComponentValueChannel, ConditionalExpression, Expression};
use crate::names;
use crate::pitches;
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

pub fn parse_symbol(varname: &str) -> GenericResult<TRef<Expression>> {
    match varname {
        "+" => return Ok(ex::VAR_ADD.clone()),
        "-" => return Ok(ex::VAR_SUBTRACT.clone()),
        "*" => return Ok(ex::VAR_MULTIPLY.clone()),
        "/" => return Ok(ex::VAR_DIVIDE.clone()),
        "sg:fdmod" => return Ok(ex::VAR_FDMOD.clone()),
        "sg:and" => return Ok(ex::VAR_AND.clone()),
        "sg:clamp" => return Ok(ex::VAR_CLAMP.clone()),
        "sg:exponentiate" => return Ok(ex::VAR_EXPONENTIATE.clone()),
        "sg:ge" => return Ok(ex::VAR_GE.clone()),
        "sg:gt" => return Ok(ex::VAR_GT.clone()),
        "sg:le" => return Ok(ex::VAR_LE.clone()),
        "sg:lt" => return Ok(ex::VAR_LT.clone()),
        "sg:max" => return Ok(ex::VAR_MAX.clone()),
        "sg:min" => return Ok(ex::VAR_MIN.clone()),
        "sg:or" => return Ok(ex::VAR_OR.clone()),
        "sg:pi" => return Ok(ex::VAR_PI.clone()),
        "sg:sample-rate" => return Ok(ex::VAR_SAMPLE_RATE.clone()),
        "sg:sine" => return Ok(ex::VAR_SINE.clone()),
        "t" => return Ok(ex::VAR_TRUE.clone()),
        _ => {}
    };
    lazy_static! {
        static ref CV_REGEX: Regex = Regex::new(r"(?x) ^component : ([0-9a-zA-Z+-]+) \. ([0-9a-zA-Z+-]+?) (?:\. (count|corresponding|first|min|max|sum|average))? (?:\. (current|previous))? $").unwrap();
        static ref NUM_REGEX: Regex = Regex::new(r"(?x) ^[+-]? (\d+) (?: \. \d+)? $").unwrap();
        static ref NAMED_PITCH_REGEX: Regex = Regex::new(r"(?x) sg:pitch:(.*?) $").unwrap();
    }
    if let Some(_) = NUM_REGEX.captures(varname) {
        return Ok(TRef::new(Expression::LiteralFloat {
            literal_value: varname.parse().unwrap(),
        }));
    }
    if let Some(cap) = CV_REGEX.captures(varname) {
        return Ok(TRef::new(Expression::ComponentValue {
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
        }));
    };
    if let Some(cap) = NAMED_PITCH_REGEX.captures(varname) {
        let note_name = cap.get(1).unwrap().as_str();
        match note_name {
            "c-1" => return Ok(ex::VAR_CMINUS1_PITCH.clone()),
            "a4" => return Ok(ex::VAR_A4_PITCH.clone()),
            "c4" => return Ok(ex::VAR_C4_PITCH.clone()),
            _ => {}
        }
        if let Some(pitch) = crate::pitches::parse_pitch(note_name) {
            return Ok(ex::multiply(
                ex::litfloat(pitch.relative_frequency(&*pitches::A4)),
                ex::VAR_A4_PITCH.clone(),
            ));
        }
    };
    parse_error!("Unrecognized expression syntax: '{}'", varname)
}

use crate::sexp::{self, SExpression};

pub fn tree_to_list<'a>(mut sexp: &'a SExpression) -> GenericResult<Vec<&'a TRef<SExpression>>> {
    let mut list = Vec::new();
    loop {
        match sexp {
            SExpression::Nil => break,
            SExpression::Tree { left, right } => {
                list.push(left);
                sexp = &**right;
            }
            _ => {
                return parse_error!(
                    "Expected nil or tree as next element of argument list, but found {}",
                    sexp
                );
            }
        }
    }
    Ok(list)
}

fn parse_conditional(cond: &TRef<SExpression>) -> GenericResult<ConditionalExpression> {
    let list = tree_to_list(&**cond)?;
    if list.len() != 2 {
        return parse_error!("Conditional expressino (cond argument) should have exactly 2 parts, but found {} in {}", list.len(), cond);
    }
    Ok(ConditionalExpression {
        condition_expression: parse_expression_from_sexp(list[0])?,
        value_expression: parse_expression_from_sexp(list[1])?,
    })
}

fn parse_cond(conds: Vec<&TRef<SExpression>>) -> GenericResult<TRef<Expression>> {
    if conds.len() < 1 {
        return parse_error!("cond must be given at least one condition");
    }
    let mut conditionals = vec![];
    for i in 0..conds.len() - 1 {
        conditionals.push(parse_conditional(&conds[i])?);
    }
    let last_condex = parse_conditional(conds.last().unwrap())?;
    if let Expression::Variable { variable_name } = &*last_condex.condition_expression {
        if &**variable_name == names::TRUE {
            return Ok(TRef::new(Expression::IfElseChain {
                conditionals: conditionals,
                default_value_expression: last_condex.value_expression,
            }));
        }
    }
    parse_error!(
        "Last condition in (cond ...) must be t, but got {}",
        last_condex.condition_expression
    )
}

fn tree_to_funcall(
    left: &TRef<SExpression>,
    right: &TRef<SExpression>,
) -> GenericResult<TRef<Expression>> {
    let function_expression = parse_expression_from_sexp(left)?;
    let mut args: Vec<TRef<Expression>> = vec![];
    let mut arg_list = &**right;
    loop {
        match arg_list {
            SExpression::Nil => {
                break;
            }
            SExpression::Tree { left, right } => {
                args.push(parse_expression_from_sexp(left)?);
                arg_list = &**right;
            }
            _ => {
                return parse_error!(
                    "Expected nil or tree as next element of argument list, but found {}",
                    arg_list
                );
            }
        }
    }
    // TODO: Not everything's a function application!
    // There will be special things, like if/else chains, etc.
    Ok(TRef::new(Expression::FunctionApplication {
        function_expression: function_expression,
        argument_expressions: args,
    }))
}
fn tree_to_expression(
    left: &TRef<SExpression>,
    right: &TRef<SExpression>,
) -> GenericResult<TRef<Expression>> {
    if let SExpression::Symbol { text: macro_name } = &**left {
        match macro_name.as_str() {
            "cond" => return parse_cond(tree_to_list(right)?),
            _ => {}
        }
    }
    tree_to_funcall(left, right)
}

pub fn parse_expression_from_sexp(sexp: &SExpression) -> GenericResult<TRef<Expression>> {
    match sexp {
        SExpression::Symbol { text } => parse_symbol(text),
        SExpression::Nil => {
            parse_error!("Nil is not a valid S-Expression to represent a TOGVM expression!")
        }
        SExpression::String { text } => Ok(TRef::new(Expression::LiteralString {
            literal_value: text.clone(),
        })),
        SExpression::Tree { left, right } => tree_to_expression(left, right),
    }
}

pub fn parse_expression_from_string(source: &str) -> GenericResult<TRef<Expression>> {
    let sexp = &*sexp::parse_sexp_from_string(source)?;
    parse_expression_from_sexp(sexp)
}

#[cfg(test)]
mod test {
    use super::parse_expression_from_string as parse_expr;
    use super::Expression::{FunctionApplication, IfElseChain, LiteralFloat, Variable};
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

    // Test parsing literal numbers

    #[test]
    fn test_parse_number_1() {
        let parsed_opt = parse_expr("1");
        assert!(parsed_opt.is_ok());
        assert!(match &*parsed_opt.unwrap() {
            LiteralFloat { literal_value } => {
                *literal_value == 1f64
            }
            _ => false,
        });
    }

    #[test]
    fn test_parse_number_plus_1() {
        let parsed_opt = parse_expr("+1");
        assert!(parsed_opt.is_ok());
        assert!(match &*parsed_opt.unwrap() {
            LiteralFloat { literal_value } => {
                *literal_value == 1f64
            }
            _ => false,
        });
    }

    #[test]
    fn test_parse_number_minus_1() {
        let parsed_opt = parse_expr("-1");
        assert!(parsed_opt.is_ok());
        assert!(match &*parsed_opt.unwrap() {
            LiteralFloat { literal_value } => {
                *literal_value == -1f64
            }
            _ => false,
        });
    }

    #[test]
    fn test_parse_number_minus_1_point_5() {
        let parsed_opt = parse_expr("-1.5");
        assert!(parsed_opt.is_ok());
        assert!(match &*parsed_opt.unwrap() {
            LiteralFloat { literal_value } => {
                *literal_value == -1.5f64
            }
            _ => false,
        });
    }

    // Compound expressions!

    #[test]
    fn test_parse_1_plus_2() {
        let parsed = parse_expr("(+ 1 2)").unwrap();
        assert!(match &*parsed {
            FunctionApplication {
                function_expression,
                argument_expressions,
            } => {
                argument_expressions.len() == 2
                    && match &**function_expression {
                        Variable { variable_name } => {
                            &**variable_name == "http://ns.nuke24.net/TOGVM/Functions/Add"
                        }
                        _ => false,
                    }
            }
            _ => false,
        });
    }

    // Cond

    #[test]
    fn test_parse_bad_cond() {
        let parsed = parse_expr("(cond)");
        assert!(parsed.is_err());
    }

    #[test]
    fn test_parse_simplest_cond() {
        let parsed = parse_expr("(cond (t 1))");
        assert_eq!(
            &*parsed.unwrap(),
            &IfElseChain {
                conditionals: vec![],
                default_value_expression: TRef::new(LiteralFloat { literal_value: 1.0 })
            }
        );
    }

    #[test]
    fn test_parse_more_complex_cond() {
        let parsed = parse_expr("(cond (2 3) (t 1))");
        assert_eq!(
            &*parsed.unwrap(),
            &IfElseChain {
                conditionals: vec![ConditionalExpression {
                    condition_expression: TRef::new(LiteralFloat { literal_value: 2.0 }),
                    value_expression: TRef::new(LiteralFloat { literal_value: 3.0 }),
                }],
                default_value_expression: TRef::new(LiteralFloat { literal_value: 1.0 })
            }
        );
    }
}
