use crate::expressionparse::parse_expression_from_string;
use crate::model::expression::{ComponentValueChannel, ConditionalExpression, Expression};
use crate::names;
use crate::strintern::intern as strintern;
use crate::util::TRef;

pub fn variable(name: TRef<String>) -> TRef<Expression> {
    TRef::new(Expression::Variable {
        variable_name: name,
    })
}

lazy_static! {
    static ref FN_CLAMP: TRef<String> = strintern("http://ns.nuke24.net/TOGVM/Functions/Clamp");
    static ref FN_LT: TRef<String> = strintern("http://ns.nuke24.net/TOGVM/Functions/IsLesserThan");
    static ref FN_LE: TRef<String> =
        strintern("http://ns.nuke24.net/TOGVM/Functions/IsLesserThanOrEqualTo");
    static ref FN_GE: TRef<String> =
        strintern("http://ns.nuke24.net/TOGVM/Functions/IsGreaterThanOrEqualTo");
    static ref FN_GT: TRef<String> = strintern("http://ns.nuke24.net/TOGVM/Functions/IsGreaterThan");
    static ref FN_AND: TRef<String> = strintern("http://ns.nuke24.net/TOGVM/Functions/And");
    static ref FN_ADD: TRef<String> = strintern("http://ns.nuke24.net/TOGVM/Functions/Add");
    static ref FN_DIVIDE: TRef<String> = strintern("http://ns.nuke24.net/TOGVM/Functions/Divide");
    static ref FN_MULTIPLY: TRef<String> = strintern("http://ns.nuke24.net/TOGVM/Functions/Multiply");
    static ref FN_OR: TRef<String> = strintern("http://ns.nuke24.net/TOGVM/Functions/Or");
    static ref FN_MIN: TRef<String> = strintern("http://ns.nuke24.net/TOGVM/Functions/Min");
    static ref FN_MAX: TRef<String> = strintern("http://ns.nuke24.net/TOGVM/Functions/Max");
    static ref FN_SUBTRACT: TRef<String> = strintern("http://ns.nuke24.net/TOGVM/Functions/Subtract");
    static ref FN_FDMOD: TRef<String> =
        strintern("http://ns.nuke24.net/TOGVM/Functions/FlooredDivisionModulo");
    static ref FN_EXPONENTIATE: TRef<String> =
        strintern("http://ns.nuke24.net/TOGVM/Functions/Exponentiate");
    static ref FN_SINE: TRef<String> = strintern("http://ns.nuke24.net/SynthGen2100/Functions/Sine");
    static ref FN_COMPONENT_VALUE: TRef<String> = strintern("http://ns.nuke24.net/SynthGen2100/Functions/ComponentValue"); // (componentName attributeName [channel] [delay] -- value)

    // Variable names

    static ref VN_CMINUS1_PITCH: TRef<String> =
        strintern(names::CMINUS1_PITCH);
    static ref VN_A4_PITCH: TRef<String> =
        strintern(names::A4_PITCH);
    static ref VN_C4_PITCH: TRef<String> =
        strintern(names::C4_PITCH);
    static ref VN_E: TRef<String> =
        strintern(names::E);
    static ref VN_PI: TRef<String> =
        strintern(names::PI);
    static ref VN_TRUE: TRef<String> =
        strintern(names::TRUE);
    static ref VN_SAMPLE_RATE: TRef<String> =
        strintern(names::SAMPLE_RATE);

    // Variables

    pub static ref VAR_A4_PITCH: TRef<Expression> = variable(VN_A4_PITCH.clone());
    pub static ref VAR_ADD: TRef<Expression> = variable(FN_ADD.clone());
    pub static ref VAR_AND: TRef<Expression> = variable(FN_AND.clone());
    pub static ref VAR_CLAMP: TRef<Expression> = variable(FN_CLAMP.clone());
    pub static ref VAR_CMINUS1_PITCH: TRef<Expression> = variable(VN_CMINUS1_PITCH.clone());
    pub static ref VAR_C4_PITCH: TRef<Expression> = variable(VN_C4_PITCH.clone());
    pub static ref VAR_MULTIPLY: TRef<Expression> = variable(FN_MULTIPLY.clone());
    pub static ref VAR_DIVIDE: TRef<Expression> = variable(FN_DIVIDE.clone());
    pub static ref VAR_EXPONENTIATE: TRef<Expression> = variable(FN_EXPONENTIATE.clone());
    pub static ref VAR_FDMOD: TRef<Expression> = variable(FN_FDMOD.clone());
    pub static ref VAR_GE: TRef<Expression> = variable(FN_GE.clone());
    pub static ref VAR_GT: TRef<Expression> = variable(FN_GT.clone());
    pub static ref VAR_LE: TRef<Expression> = variable(FN_LE.clone());
    pub static ref VAR_LT: TRef<Expression> = variable(FN_LT.clone());
    pub static ref VAR_MAX: TRef<Expression> = variable(FN_MAX.clone());
    pub static ref VAR_MIN: TRef<Expression> = variable(FN_MIN.clone());
    pub static ref VAR_OR: TRef<Expression> = variable(FN_OR.clone());
    pub static ref VAR_SAMPLE_RATE: TRef<Expression> = variable(VN_SAMPLE_RATE.clone());
    pub static ref VAR_SINE: TRef<Expression> = variable(FN_SINE.clone());
    pub static ref VAR_SUBTRACT: TRef<Expression> = variable(FN_SUBTRACT.clone());
    pub static ref VAR_PI: TRef<Expression> = variable(VN_PI.clone());
    pub static ref VAR_E: TRef<Expression> = variable(VN_E.clone());
    pub static ref VAR_TRUE: TRef<Expression> = variable(VN_TRUE.clone());
}

pub fn var(name: &TRef<String>) -> TRef<Expression> {
    TRef::new(Expression::Variable {
        variable_name: name.clone(),
    })
}
pub fn named_funcapp(name: &TRef<String>, args: Vec<TRef<Expression>>) -> TRef<Expression> {
    TRef::new(Expression::FunctionApplication {
        function_expression: var(name),
        argument_expressions: args,
    })
}
pub fn le(a: TRef<Expression>, b: TRef<Expression>) -> TRef<Expression> {
    named_funcapp(&FN_LE, vec![a, b])
}
pub fn lt(a: TRef<Expression>, b: TRef<Expression>) -> TRef<Expression> {
    named_funcapp(&FN_LT, vec![a, b])
}
pub fn ge(a: TRef<Expression>, b: TRef<Expression>) -> TRef<Expression> {
    named_funcapp(&FN_GE, vec![a, b])
}
pub fn gt(a: TRef<Expression>, b: TRef<Expression>) -> TRef<Expression> {
    named_funcapp(&FN_GT, vec![a, b])
}
pub fn and(a: TRef<Expression>, b: TRef<Expression>) -> TRef<Expression> {
    named_funcapp(&FN_AND, vec![a, b])
}
pub fn component_value(
    component_name: &str,
    attribute_name: &str,
    channel: ComponentValueChannel,
    delay_samplex_expression: &TRef<Expression>,
) -> TRef<Expression> {
    TRef::new(Expression::ComponentValue {
        component_name: component_name.to_string(),
        attribute_name: attribute_name.to_string(),
        channel: channel,
        delay_samples_expression: delay_samplex_expression.clone(),
    })
}
pub fn litfloat(value: f64) -> TRef<Expression> {
    TRef::new(Expression::LiteralFloat {
        literal_value: value,
    })
}
pub fn add_list(values: Vec<TRef<Expression>>) -> TRef<Expression> {
    TRef::new(Expression::FunctionApplication {
        function_expression: VAR_ADD.clone(),
        argument_expressions: values,
    })
}
pub fn add(a: TRef<Expression>, b: TRef<Expression>) -> TRef<Expression> {
    add_list(vec![a, b])
}
pub fn subtract(minuend: TRef<Expression>, subtrahend: TRef<Expression>) -> TRef<Expression> {
    TRef::new(Expression::FunctionApplication {
        function_expression: VAR_SUBTRACT.clone(),
        argument_expressions: vec![minuend, subtrahend],
    })
}
pub fn multiply_list(values: Vec<TRef<Expression>>) -> TRef<Expression> {
    TRef::new(Expression::FunctionApplication {
        function_expression: VAR_MULTIPLY.clone(),
        argument_expressions: values,
    })
}
pub fn multiply(a: TRef<Expression>, b: TRef<Expression>) -> TRef<Expression> {
    multiply_list(vec![a, b])
}
pub fn divide(dividend: TRef<Expression>, divisor: TRef<Expression>) -> TRef<Expression> {
    TRef::new(Expression::FunctionApplication {
        function_expression: VAR_DIVIDE.clone(),
        argument_expressions: vec![dividend, divisor],
    })
}
pub fn exponentiate(a: TRef<Expression>, b: TRef<Expression>) -> TRef<Expression> {
    TRef::new(Expression::FunctionApplication {
        function_expression: VAR_EXPONENTIATE.clone(),
        argument_expressions: vec![a, b],
    })
}
pub fn if_else_chain(mut args: Vec<TRef<Expression>>) -> TRef<Expression> {
    if args.len() % 2 != 1 {
        panic!(
            "Argument list given to if_else_chain must have odd length, but was {}",
            args.len()
        )
    }
    let mut conditionals = vec![];
    while args.len() >= 2 {
        let cond = args.remove(0);
        let val = args.remove(0);
        conditionals.push(ConditionalExpression {
            condition_expression: cond,
            value_expression: val,
        });
    }
    TRef::new(Expression::IfElseChain {
        conditionals: conditionals,
        default_value_expression: args.remove(0),
    })
}
pub fn sine(a: TRef<Expression>) -> TRef<Expression> {
    TRef::new(Expression::FunctionApplication {
        function_expression: variable(FN_SINE.clone()),
        argument_expressions: vec![a],
    })
}
pub fn fdmod(dividend: TRef<Expression>, divisor: TRef<Expression>) -> TRef<Expression> {
    TRef::new(Expression::FunctionApplication {
        function_expression: variable(FN_FDMOD.clone()),
        argument_expressions: vec![dividend, divisor],
    })
}
pub fn parse(src: &str) -> TRef<Expression> {
    parse_expression_from_string(src).unwrap()
}
