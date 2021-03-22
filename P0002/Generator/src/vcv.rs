use crate::model::DeviceClass;
use crate::util::TRef;
use std::collections::HashMap;

//// Widget stuff

// TODO: This widget/panel stuff is also not VCV-specific;
// move it out into model::panel or something!

pub struct WidgetPosition {
    pub x: f32,
    pub y: f32,
}
pub struct PlacedWidget {
    pub position: WidgetPosition,
    pub widget: TRef<Widget>,
}

pub enum Widget {
    Label { class_name: String, text: String },
    Decoration { class_name: String },
    Input { name: String, class_name: String },
    Output { name: String, class_name: String },
    Param { name: String, class_name: String },
    Light { name: String, class_name: String },
}

pub struct ModuleWidgetClass {
    pub size: WidgetPosition,
    pub panel_svg_path: String,
    pub widgets: Vec<PlacedWidget>,
}

pub struct Model {
    pub module_class_key: String,
    pub widget_class_key: String,
}

pub struct Plugin {
    pub slug: String,
    // Keys will be used as suggested class names
    pub module_classes: HashMap<String, DeviceClass>,
    pub module_widget_classes: HashMap<String, ModuleWidgetClass>,
    // Key is slug
    pub models: HashMap<String, Model>,
}
