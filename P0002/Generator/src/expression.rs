use crate::util::TRef;
use core::fmt;

#[derive(Debug)]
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
    },
    DelayValue {
	component_name: String,
	delay_expression: TRef<Expression>,
    }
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
