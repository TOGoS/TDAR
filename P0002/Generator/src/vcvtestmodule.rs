use crate::expression::Expression;
use crate::vcv::{VCVModuleClass, VCVModuleInput, VCVModuleLight, VCVModuleOutput, ValueNode};
use std::collections::HashMap;

// Expression construction helper functions
mod ex {
    use crate::expression::{ComponentValueChannel, Expression};
    use crate::util::TRef;

    fn name(name: &str) -> TRef<String> {
        TRef::new(name.to_string())
    }

    // It is getting to the point where maybe I should be parsing some RDF, huh?

    lazy_static! {
        static ref FN_LT: TRef<String> = name("http://ns.nuke24.net/TOGVM/Functions/IsLesserThan");
        static ref FN_LE: TRef<String> =
            name("http://ns.nuke24.net/TOGVM/Functions/IsLesserThanOrEqualTo");
        static ref FN_GE: TRef<String> =
            name("http://ns.nuke24.net/TOGVM/Functions/IsGreaterThanOrEqualTo");
        static ref FN_GT: TRef<String> = name("http://ns.nuke24.net/TOGVM/Functions/IsGreaterThan");
        static ref FN_AND: TRef<String> = name("http://ns.nuke24.net/TOGVM/Functions/And");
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
}

pub fn make_test_module() -> VCVModuleClass {
    let mut modconfig: VCVModuleClass = VCVModuleClass {
        params: HashMap::new(),
        inputs: HashMap::new(),
        outputs: HashMap::new(),
        lights: HashMap::new(),
        value_nodes: HashMap::new(),
    };
    modconfig
        .inputs
        .insert("gate".to_string(), VCVModuleInput {});
    modconfig
        .outputs
        .insert("out0".to_string(), VCVModuleOutput {});
    modconfig
        .lights
        .insert("trigger-light".to_string(), VCVModuleLight {});
    modconfig.value_nodes.insert(
        "gate.value".to_string(),
        ValueNode::Input {
            //component_name: "gate".to_string(),
            //attribute_name: "value".to_string(),
        },
    );
    modconfig.value_nodes.insert(
        "out0.value".to_string(),
        ValueNode::Generated {
            // Beh just pass gate through for now lol
            channel_count_expression: Expression::parse("component:gate.value.nchannels").unwrap(),
            new_value_expression: Expression::parse("component:gate.value").unwrap(),
        },
    );
    modconfig.value_nodes.insert(
        "trigger.value".to_string(),
        ValueNode::Generated {
            channel_count_expression: Expression::parse("component:gate.value.nchannels").unwrap(),
            new_value_expression: ex::and(
                ex::le(
                    Expression::parse("component:gate.value.previous").unwrap(),
                    ex::litfloat(0.0),
                ),
                ex::gt(
                    Expression::parse("component:gate.value.current").unwrap(),
                    ex::litfloat(0.0),
                ),
            ),
        },
    );
    modconfig.value_nodes.insert(
        "trigger-light.brightness".to_string(),
        ValueNode::Generated {
            channel_count_expression: ex::litfloat(1.0),
            new_value_expression: Expression::parse("component:trigger.value.first").unwrap(),
        },
    );

    modconfig
}
