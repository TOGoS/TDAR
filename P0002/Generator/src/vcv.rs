use crate::model::device::DevicePrototype;
use crate::model::widget::Widget;
use crate::util::TRef;
use std::collections::HashMap;

//// Widget stuff

// TODO: This widget/panel stuff is also not VCV-specific;
// move it out into model::panel or something!

pub struct Model {
    pub module_class_key: String,
    pub widget_class_key: String,
}

pub struct Plugin {
    pub slug: String,
    // Keys will be used as suggested class names
    pub devices: HashMap<String, TRef<DevicePrototype>>,
    pub panels: HashMap<String, TRef<Widget>>,
    // Key is slug
    pub models: HashMap<String, Model>,
}
