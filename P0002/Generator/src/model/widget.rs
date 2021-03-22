use crate::util::TRef;

#[derive(Clone,Copy)]
pub struct WidgetPosition {
    pub x: f32,
    pub y: f32,
}
impl std::ops::Add for &WidgetPosition {
    type Output = WidgetPosition;

    fn add(self, other: Self) -> Self::Output {
        Self::Output {
            x: self.x + other.x,
            y: self.y + other.y,
        }
    }
}

pub struct PlacedWidget {
    pub position: WidgetPosition,
    pub widget: TRef<Widget>,
}

pub enum Widget {
    Label {
        class_name: String,
        text: String,
    },
    Decoration {
        class_name: String,
    },
    Input {
        name: String,
        class_name: String,
    },
    Output {
        name: String,
        class_name: String,
    },
    Param {
        name: String,
        class_name: String,
    },
    Light {
        name: String,
        class_name: String,
    },
    Panel {
        // TODO: Indicate bounds instead of size
        // so that arbitrrary origin can be used
        // VCV likes 0,0 to be the top-left corner, but we don't
        // need to limit ourselves that way!
        size: WidgetPosition,
        widgets: Vec<PlacedWidget>,
    },
}

impl Widget {
    pub fn type_name(&self) -> &'static str {
        match self {
            Widget::Label { .. } => "Label",
            Widget::Decoration { .. } => "Decoration",
            Widget::Input { .. } => "Input",
            Widget::Output { .. } => "Output",
            Widget::Param { .. } => "Param",
            Widget::Light { .. } => "Light",
            Widget::Panel { .. } => "Panel",
        }
    }
}
