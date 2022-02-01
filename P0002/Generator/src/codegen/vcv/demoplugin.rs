use crate::codegen::vcv;
use crate::model::device::{DeviceComponent, DevicePrototype, SignalType};
use crate::model::widget::{PlacedWidget, SurfaceTexture, Widget, WidgetBounds, WidgetPosition};
use crate::util::TRef;
use std::collections::HashMap;

use crate::expressions as ex;

pub fn make_test_device() -> TRef<DevicePrototype> {
    let mut device: DevicePrototype = DevicePrototype {
        description: Some("P0002 make_test_device()-generated device".to_string()),
        components: Vec::new(),
    };

    device.components.push(TRef::new(DeviceComponent::Input {
        signal_type: SignalType::UnitUnipolarCv,
        name: "gate".to_string(),
        title: Some("Gate".to_string()),
    }));
    device.components.push(TRef::new(DeviceComponent::Input {
        signal_type: SignalType::UnitPerOctave,
        name: "voct".to_string(),
        title: Some("V/Oct".to_string()),
    }));

    device.components.push(TRef::new(DeviceComponent::Output {
        name: "sinout".to_string(),
        title: Some("Sine".to_string()),
        channel_count_expression: ex::parse("component:gate.value.count"),
        signal_type: SignalType::AudioOrBipolarCv,
        value_expression: ex::multiply(
            ex::sine(ex::divide(
                ex::multiply_list(vec![
                    ex::parse("component:noteclock.value"),
                    ex::litfloat(261.6256), // TODO: Variable for FREQ_C4
                    ex::litfloat(6.2831),   // TODO: Variable (constant) for Pi
                    ex::exponentiate(ex::litfloat(2.0), ex::parse("component:voct.value")),
                ]),
                ex::VAR_SAMPLE_RATE.clone(),
            )),
            ex::parse("component:gate.value"), // TODO: Smooth
        ),
    }));
    device.components.push(TRef::new(DeviceComponent::Output {
        name: "sawout".to_string(),
        title: Some("Saw".to_string()),
        signal_type: SignalType::AudioOrBipolarCv,
        channel_count_expression: ex::parse("component:gate.value.count"),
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
                                ex::VAR_SAMPLE_RATE.clone(),
                            ),
                        ]),
                        ex::litfloat(1.0),
                    ),
                    ex::litfloat(2.0),
                ]),
            ),
            ex::parse("component:gate.value"), // TODO: Smooth
        ),
    }));
    device.components.push(TRef::new(DeviceComponent::Output {
        name: "trigger".to_string(),
        title: Some("Trigger".to_string()),
        signal_type: SignalType::AudioOrBipolarCv,
        channel_count_expression: ex::parse("component:gate.value.count"),
        value_expression: ex::and(
            ex::le(
                ex::parse("component:gate.value.previous"),
                ex::litfloat(0.3),
            ),
            ex::gt(ex::parse("component:gate.value.current"), ex::litfloat(0.3)),
        ),
    }));

    device
        .components
        .push(TRef::new(DeviceComponent::Indicator {
            name: "gate-light".to_string(),
            title: Some("Gate".to_string()),
            // TODO: max(trigger.value, trigger-light.value.previous * 0.95 or so)
            // And really, that 0.95 or so should be based on time since previous update,
            // so I'll need an exponential operator and a sample length variable
            value_expression: ex::parse("component:gate.value.max"),
        }));
    device
        .components
        .push(TRef::new(DeviceComponent::Indicator {
            name: "trigger-light".to_string(),
            title: Some("Trigger".to_string()),
            // TODO: max(trigger.value, trigger-light.value.previous * 0.95 or so)
            // And really, that 0.95 or so should be based on time since previous update,
            // so I'll need an exponential operator and a sample length variable
            value_expression: ex::if_else_chain(vec![
                // TODO: Just use max here lol.
                // After I fix if else chain.
                ex::parse("component:trigger.value.max"),
                ex::litfloat(1.0),
                ex::multiply(
                    ex::parse("component:trigger-light.value.previous"),
                    ex::litfloat(0.9998),
                ),
            ]),
        }));

    device.components.push(TRef::new(DeviceComponent::Buffer {
        name: "noteclock".to_string(),
        title: Some("Note Clock".to_string()),
        channel_count_expression: ex::parse("component:gate.value.count"),
        value_expression: ex::if_else_chain(vec![
            ex::parse("component:trigger.value"),
            ex::litfloat(0.0),
            ex::add(
                ex::parse("component:noteclock.value.previous"),
                ex::litfloat(1.0),
            ),
        ]),
    }));

    TRef::new(device)
}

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

// I might change these names a little
// after trying to represent this in RDF+XML...
// Thinking 'Panel' is confusing since it is a namespace,
// but I might have a specific widget type called 'Panel',
// and also I will probably make mistakes here.   So maybe things like...
// - http://ns.nuke24.net/SynthGen2100/P0002/Widget/Panel
// - http://ns.nuke24.net/SynthGen2100/P0002/Widget/PJ301MPort
// - http://ns.nuke24.net/SynthGen2100/P0002/Widget/ScrewSilver
// etc would be appropriate.

const WC_SCREW_SILVER: &str = "http://ns.nuke24.net/SynthGen2100/Widget/VCV/ScrewSilver";
const WC_PJ301MPORT: &str = "http://ns.nuke24.net/SynthGen2100/Widget/VCV/PJ301MPort";
const WC_RED_LIGHT: &str = "http://ns.nuke24.net/SynthGen2100/Widget/VCV/MediumRedLight";
const WC_ROUND_BLACK_KNOB: &str = "http://ns.nuke24.net/SynthGen2100/Widget/VCV/RoundBlackKnob";
const WC_INPUT_FRAME: &str = "http://ns.nuke24.net/SynthGen2100/Widget/P0002/InputFrame";
const WC_OUTPUT_FRAME: &str = "http://ns.nuke24.net/SynthGen2100/Widget/P0002/OutputFrame";

pub fn make_test_device_panel() -> TRef<Widget> {
    let width = 45.0;
    let center_x = width / 2.0;

    let screw = TRef::new(Widget::Decoration {
        class_name: WC_SCREW_SILVER.to_string(),
    });

    TRef::new(Widget::Panel {
        bounds: WidgetBounds {
            x0: 0.0,
            y0: 0.0,
            x1: 45.0,
            y1: 380.0,
        },
        surface_texture: TRef::new(SurfaceTexture::Default),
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
    })
}

// TODO: Split out platform-agnostic model generation
// to its own module.

pub fn make_test_plugin() -> vcv::Plugin {
    let mut devices = HashMap::<String, TRef<DevicePrototype>>::new();
    devices.insert("some module".to_string(), make_test_device());

    let mut panels = HashMap::<String, TRef<Widget>>::new();
    panels.insert("some widget".to_string(), make_test_device_panel());

    let mut models = HashMap::<String, vcv::Model>::new();
    models.insert(
        "SG2100-P0002-DemoModel".to_string(),
        vcv::Model {
            title: Some("SynthGen2100 Built-in Demo Model".to_string()),
            description: Some("A crappy oscillator with sine and saw outputs".to_string()),
            device_key: "some module".to_string(),
            panel_key: "some widget".to_string(),
        },
    );

    vcv::Plugin {
        slug: "SG2100-P0002-DemoPlugin".to_string(),
        version: Some(vcv::PartialVcvPluginVersion {
            minor: 1,
            revision: 0,
        }),
        brand_name: Some("SynthGen2100".to_string()),
        title: Some("SynthGen2100 Built-in VCV Plugin".to_string()),
        description: Some("Very simple, crappy, proof-of-concept plugin".to_string()),
        devices: devices,
        panels: panels,
        models: models,
    }
}
