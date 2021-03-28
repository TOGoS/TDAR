use crate::util::TRef;
use core::fmt;

// TODO: Expressions are part of the public data model.  Put this in model::expression.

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
            "count" => ComponentValueChannel::ChannelCount,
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
        // TODO: Replace with literal rational
        literal_value: f64,
    },
    LiteralString {
        literal_value: TRef<String>,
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
