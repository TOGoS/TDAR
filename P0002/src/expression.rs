#[path="./util.rs"]
mod util;

use util::TRef;

pub enum Expression {
    LiteralFloat { literal_value: f64 },
    // Temporary:
    Variable { variable_name: TRef<String> },
    FunctionApplication { function_expression: TRef<Expression>, argument_expressions: Vec<TRef<Expression>> },
}
