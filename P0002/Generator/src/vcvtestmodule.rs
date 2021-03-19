use crate::expression::Expression;
use crate::vcv::{self, ModuleClass, ModuleComponent};
use std::collections::HashMap;

// Expression construction helper functions
mod ex {
    use crate::expression::{ComponentValueChannel, ConditionalExpression, Expression};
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
        static ref FN_ADD: TRef<String> = name("http://ns.nuke24.net/TOGVM/Functions/Add");
        static ref FN_SUBTRACT: TRef<String> =
            name("http://ns.nuke24.net/TOGVM/Functions/Subtract");
        static ref FN_MULTIPLY: TRef<String> =
            name("http://ns.nuke24.net/TOGVM/Functions/Multiply");
        static ref FN_DIVIDE: TRef<String> = name("http://ns.nuke24.net/TOGVM/Functions/Divide");
        static ref FN_FDMOD: TRef<String> =
            name("http://ns.nuke24.net/TOGVM/Functions/FlooredDivisionModulo");
        static ref FN_EXPONENTIATE: TRef<String> =
            name("http://ns.nuke24.net/TOGVM/Functions/Exponentiate");
        static ref FN_SINE: TRef<String> = name("http://ns.nuke24.net/SynthGen2100/Functions/Sine");
        static ref VN_SAMPLE_RATE: TRef<String> =
            name("http://ns.nuke24.net/SynthGen2100/Variables/SampleRate");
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
            function_expression: var(&FN_ADD.clone()),
            argument_expressions: values,
        })
    }
    pub fn add(a: TRef<Expression>, b: TRef<Expression>) -> TRef<Expression> {
        add_list(vec![a, b])
    }
    pub fn subtract(minuend: TRef<Expression>, subtrahend: TRef<Expression>) -> TRef<Expression> {
        TRef::new(Expression::FunctionApplication {
            function_expression: var(&FN_SUBTRACT.clone()),
            argument_expressions: vec![minuend, subtrahend],
        })
    }
    pub fn multiply_list(values: Vec<TRef<Expression>>) -> TRef<Expression> {
        TRef::new(Expression::FunctionApplication {
            function_expression: var(&FN_MULTIPLY.clone()),
            argument_expressions: values,
        })
    }
    pub fn multiply(a: TRef<Expression>, b: TRef<Expression>) -> TRef<Expression> {
        multiply_list(vec![a, b])
    }
    pub fn divide(dividend: TRef<Expression>, divisor: TRef<Expression>) -> TRef<Expression> {
        TRef::new(Expression::FunctionApplication {
            function_expression: var(&FN_DIVIDE.clone()),
            argument_expressions: vec![dividend, divisor],
        })
    }
    pub fn exponentiate(a: TRef<Expression>, b: TRef<Expression>) -> TRef<Expression> {
        TRef::new(Expression::FunctionApplication {
            function_expression: var(&FN_EXPONENTIATE.clone()),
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
            function_expression: var(&FN_SINE.clone()),
            argument_expressions: vec![a],
        })
    }
    pub fn fdmod(dividend: TRef<Expression>, divisor: TRef<Expression>) -> TRef<Expression> {
        TRef::new(Expression::FunctionApplication {
            function_expression: var(&FN_FDMOD.clone()),
            argument_expressions: vec![dividend, divisor],
        })
    }
    pub fn parse(src: &str) -> TRef<Expression> {
        Expression::parse(src).unwrap()
    }

    pub fn variable(name: TRef<String>) -> TRef<Expression> {
        TRef::new(Expression::Variable { variable_name: name })
    }

    lazy_static! {
        pub static ref VAR_SAMPLE_RATE: TRef<Expression> = variable(VN_SAMPLE_RATE.clone());
    }
}

pub fn make_test_module() -> ModuleClass {
    let mut modconfig: ModuleClass = ModuleClass {
        components: Vec::new(),
    };

    modconfig.components.push(ModuleComponent::Input {
        name: "gate".to_string(),
    });
    modconfig.components.push(ModuleComponent::Input {
        name: "voct".to_string(),
    });

    modconfig.components.push(ModuleComponent::Output {
        name: "sinout".to_string(),
        // Beh just pass gate through for now lol
        channel_count_expression: Expression::parse("component:gate.value.nchannels").unwrap(),
        value_expression: ex::multiply(
            ex::sine(ex::multiply(
                ex::parse("component:noteclock.value"),
                ex::divide(
                    ex::multiply_list(vec![
                        ex::litfloat(261.6256), // TODO: Variable for FREQ_C4
                        ex::litfloat(6.2831),   // TODO: Variable (constant) for Pi
                        ex::exponentiate(ex::litfloat(2.0), ex::parse("component:voct.value")),
                    ]),
                    ex::VAR_SAMPLE_RATE.clone(),
                ),
            )),
            ex::parse("component:gate.value"), // TODO: Smooth
        ),
    });
    modconfig.components.push(ModuleComponent::Output {
        name: "sawout".to_string(),
        // Beh just pass gate through for now lol
        channel_count_expression: Expression::parse("component:gate.value.nchannels").unwrap(),
        value_expression: ex::multiply(
            ex::subtract(
                ex::litfloat(1.0),
                ex::multiply_list(vec![
                    ex::fdmod(
                        ex::multiply_list(vec![
                            ex::parse("component:noteclock.value"),
                            ex::divide(
                                ex::multiply_list(vec![
                                    ex::litfloat(261.6256), // TODO: Variable for FREQ_C4
                                    ex::exponentiate(
                                        ex::litfloat(2.0),
                                        ex::parse("component:voct.value"),
                                    ),
                                ]),
				ex::VAR_SAMPLE_RATE.clone()
                            ),
                        ]),
                        ex::litfloat(1.0),
                    ),
                    ex::litfloat(2.0),
                ]),
            ),
            ex::parse("component:gate.value"), // TODO: Smooth
        ),
    });
    modconfig.components.push(ModuleComponent::Output {
        name: "trigger".to_string(),
        channel_count_expression: Expression::parse("component:gate.value.nchannels").unwrap(),
        value_expression: ex::and(
            ex::le(
                Expression::parse("component:gate.value.previous").unwrap(),
                ex::litfloat(0.3),
            ),
            ex::gt(
                Expression::parse("component:gate.value.current").unwrap(),
                ex::litfloat(0.3),
            ),
        ),
    });

    modconfig.components.push(ModuleComponent::Light {
        name: "gate-light".to_string(),
        // TODO: max(trigger.value, trigger-light.value.previous * 0.95 or so)
        // And really, that 0.95 or so should be based on time since previous update,
        // so I'll need an exponential operator and a sample length variable
        brightness_expression: Expression::parse("component:gate.value.max").unwrap(),
    });
    modconfig.components.push(ModuleComponent::Light {
        name: "trigger-light".to_string(),
        // TODO: max(trigger.value, trigger-light.value.previous * 0.95 or so)
        // And really, that 0.95 or so should be based on time since previous update,
        // so I'll need an exponential operator and a sample length variable
        brightness_expression: ex::if_else_chain(vec![
            // TODO: Just use max here lol.
            // After I fix if else chain.
            Expression::parse("component:trigger.value.max").unwrap(),
            ex::litfloat(1.0),
            ex::multiply(
                Expression::parse("component:trigger-light.brightness.previous").unwrap(),
                ex::litfloat(0.9998),
            ),
        ]),
    });

    modconfig.components.push(ModuleComponent::InternalBuffer {
        name: "noteclock".to_string(),
        channel_count_expression: Expression::parse("component:gate.value.nchannels").unwrap(),
        value_expression: ex::if_else_chain(vec![
            Expression::parse("component:trigger.value").unwrap(),
            ex::litfloat(0.0),
            ex::add(
                Expression::parse("component:noteclock.value.previous").unwrap(),
                ex::litfloat(1.0),
            ),
        ]),
    });

    modconfig
}

use crate::util::TRef;
use crate::vcv::{ModuleWidgetClass, PlacedWidget, Widget, WidgetPosition};

/*

From Rack-SDK/include/app/common.hpp:

    // A 1HPx3U module should be 15x380 pixels. Thus the width of a module should be a factor of 15.
    static const float RACK_GRID_WIDTH = 15;
    static const float RACK_GRID_HEIGHT = 380;

    static const float SVG_DPI = 75.f;
    static const float MM_PER_IN = 25.4f;

    /** Converts millimeter measurements to pixels */
    inline float mm2px(float mm) {
        return mm * (SVG_DPI / MM_PER_IN);
    }

What do these mean?

  px = mm * (SVG_DPI / (MM_PER_IN mm/in));
  px = mm * (SVG_DPI / (mm/in))
  px = mm * SVG_DPI * in / mm
  px = SVG_DPI * in
  px/in = SVG_DPI

So SVG_DPI is pixels per inch.

Oh duh.

    inline float in2px(float in) {
        return in * SVG_DPI;
    }

Anyway,
15px = 0.2 in, which checks out.
380 px = (/ 380 75.0) = 5.067in.
A bit under 3U, which would be 5.25in (* 5.25 75)

  1 in = 75 px
  1 mm = 2.95 px

(defun vcv-px-to-in (px) (/ px 75.0))
(defun vcv-px-to-mm (px) (* 25.4 (/ px 75.0)))

https://community.vcvrack.com/t/question-about-module-height-and-hp/8035/2 says

> Module front panels are all 3U high (1U = 1.75 inch = 1.75" = 44.45mm, 3U = 133.4 mm).
> The final height of the front panels is a bit less than 133.4 mm
> as the rim of the mounting rails has to taken into considerattion.
> Consequently the final height is 128.5 mm for all A-100 front panels.

I guess that rim they're talking about is what's circled in this pic:
https://www.muffwiggler.com/forum/userpix/6763_rail_1.jpg

Indeed, (* 128.5 (/ 1 25.4)) = 5.059.  Pretty close.

Anyway, a grid width of 0.2in = 5.08mm = 15px is fine.

I/O ports appear to need about 2/5in at a minimum.

VCV's standard modules put output ports centered at 332px from the top,
34px between (a little under 1/2")

The height might be trickier. 380 / 15 is not an integer.
But 380 / 5 is.  15ths of inches.  Yuck!  Though not so weird
when we're using 5ths of inches in the other direction.
And if we stick to that we get integer pixel coordinates.

To get the center of the bottom row of outputs to line up
with the standard ones, we can offset the Y grid 2 pixels down
from the top of the module.

Proposed grid:
- x = 0 + 5 xg
- y = 2 + 5 yg

What do we call these units?  SGVCVs?

*/

fn gridpos(x: f32, y: f32) -> WidgetPosition {
    WidgetPosition {
        x: x * 5.0,
        y: y * 5.0 + 2.0,
    }
}

fn pixpos(x: f32, y: f32) -> WidgetPosition {
    WidgetPosition { x: x, y: y }
}

const CG_X: f32 = 35.0;
const CG_Y: f32 = 45.0;
const CG_X0: f32 = 17.0;
const TOPSCREW_Y: f32 = 7.5;
const BOTTOMSCREW_Y: f32 = 380.0 - 7.5;
const CG_Y0: f32 = 15.0 + 28.0;
const BOTTOM_ROW_Y: f32 = 332.0;

fn widgat(pos: WidgetPosition, widg: TRef<Widget>) -> PlacedWidget {
    PlacedWidget {
        position: pos,
        widget: widg,
    }
}

const WC_SCREW_SILVER: &str = "http://ns.nuke24.net/SynthGen2100/Panel/Component/VCV/ScrewSilver";
const WC_PJ301MPORT: &str = "http://ns.nuke24.net/SynthGen2100/Panel/Component/VCV/PJ301MPort";
const WC_RED_LIGHT: &str = "http://ns.nuke24.net/SynthGen2100/Panel/Component/VCV/MediumRedLight";
const WC_ROUND_BLACK_KNOB: &str =
    "http://ns.nuke24.net/SynthGen2100/Panel/Component/VCV/RoundBlackKnob";
const WC_INPUT_FRAME: &str = "http://ns.nuke24.net/SynthGen2100/Panel/Component/P0002/InputFrame";
const WC_OUTPUT_FRAME: &str = "http://ns.nuke24.net/SynthGen2100/Panel/Component/P0002/OutputFrame";

pub fn make_test_module_widget() -> ModuleWidgetClass {
    let width = 45.0;
    let center_x = width / 2.0;

    let screw = TRef::new(Widget::Decoration {
        class_name: WC_SCREW_SILVER.to_string(),
    });

    ModuleWidgetClass {
        size: pixpos(45.0, 380.0),
        panel_svg_path: "res/3GridBlank.svg".to_string(), // Can we get by with no panel?
        widgets: vec![
            widgat(pixpos(center_x, TOPSCREW_Y), screw.clone()),
            widgat(pixpos(center_x, BOTTOMSCREW_Y), screw.clone()),
            widgat(
                pixpos(center_x, 0.0 * CG_Y + CG_Y0),
                TRef::new(Widget::Label {
                    class_name: WC_INPUT_FRAME.to_string(),
                    text: "GATE".to_string(),
                }),
            ),
            widgat(
                pixpos(center_x, 0.0 * CG_Y + CG_Y0),
                TRef::new(Widget::Input {
                    name: "gate".to_string(),
                    class_name: WC_PJ301MPORT.to_string(),
                }),
            ),
            widgat(
                pixpos(center_x, 1.0 * CG_Y + CG_Y0),
                TRef::new(Widget::Label {
                    class_name: WC_INPUT_FRAME.to_string(),
                    text: "VOCT".to_string(),
                }),
            ),
            widgat(
                pixpos(center_x, 1.0 * CG_Y + CG_Y0),
                TRef::new(Widget::Input {
                    name: "voct".to_string(),
                    class_name: WC_PJ301MPORT.to_string(),
                }),
            ),
            widgat(
                pixpos(center_x, 2.0 * CG_Y + CG_Y0),
                TRef::new(Widget::Light {
                    name: "trigger-light".to_string(),
                    class_name: WC_RED_LIGHT.to_string(),
                }),
            ),
            widgat(
                pixpos(center_x, 2.5 * CG_Y + CG_Y0),
                TRef::new(Widget::Light {
                    name: "gate-light".to_string(),
                    class_name: WC_RED_LIGHT.to_string(),
                }),
            ),
            widgat(
                pixpos(center_x, BOTTOM_ROW_Y - 1.0 * CG_Y),
                TRef::new(Widget::Label {
                    class_name: WC_OUTPUT_FRAME.to_string(),
                    text: "SINE".to_string(),
                }),
            ),
            widgat(
                pixpos(center_x, BOTTOM_ROW_Y - 1.0 * CG_Y),
                TRef::new(Widget::Output {
                    name: "sinout".to_string(),
                    class_name: WC_PJ301MPORT.to_string(),
                }),
            ),
            widgat(
                pixpos(center_x, BOTTOM_ROW_Y),
                TRef::new(Widget::Label {
                    class_name: WC_OUTPUT_FRAME.to_string(),
                    text: "SAW".to_string(),
                }),
            ),
            widgat(
                pixpos(center_x, BOTTOM_ROW_Y),
                TRef::new(Widget::Output {
                    name: "sawout".to_string(),
                    class_name: WC_PJ301MPORT.to_string(),
                }),
            ),
        ],
    }
}

pub fn make_test_plugin() -> vcv::Plugin {
    let mut module_classes = HashMap::<String, vcv::ModuleClass>::new();
    module_classes.insert("some module".to_string(), make_test_module());

    let mut module_widget_classes = HashMap::<String, vcv::ModuleWidgetClass>::new();
    module_widget_classes.insert("some widget".to_string(), make_test_module_widget());

    let mut models = HashMap::<String, vcv::Model>::new();
    models.insert(
        "SG2100TPModel1".to_string(),
        vcv::Model {
            module_class_key: "some module".to_string(),
            widget_class_key: "some widget".to_string(),
        },
    );

    vcv::Plugin {
        slug: "SG2100TP".to_string(),
        module_classes: module_classes,
        module_widget_classes: module_widget_classes,
        models: models,
    }
}
