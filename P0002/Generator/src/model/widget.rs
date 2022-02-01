use crate::util::TRef;

#[derive(Clone, Copy, Debug, PartialEq)]
pub enum SurfaceTexture {
    Default,
    BasicColor { argb_color: u32 },
}

#[derive(Clone, Copy, Debug, PartialEq)]
pub struct WidgetPosition {
    // These are...in vcvpx, I guess?  1 vcvpx = 1/75 inch
    pub x: f32,
    pub y: f32,
}
impl WidgetPosition {
    pub fn scale(&self, scale: f64) -> WidgetPosition {
        return WidgetPosition {
            x: (self.x as f64 * scale) as f32,
            y: (self.y as f64 * scale) as f32,
        };
    }
}

#[derive(Debug, PartialEq)]
pub struct WidgetBounds {
    pub x0: f32,
    pub y0: f32,
    pub x1: f32,
    pub y1: f32,
}
impl WidgetBounds {
    pub fn top_left(&self) -> WidgetPosition {
        WidgetPosition {
            x: self.x0,
            y: self.y0,
        }
    }
    pub fn bottom_right(&self) -> WidgetPosition {
        WidgetPosition {
            x: self.x1,
            y: self.y1,
        }
    }
    pub fn size(&self) -> WidgetPosition {
        WidgetPosition {
            x: self.x1 - self.x0,
            y: self.y1 - self.y0,
        }
    }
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

#[derive(Debug)]
pub struct PlacedWidget {
    pub position: WidgetPosition,
    pub widget: TRef<Widget>,
}

// I'm not sure how best to structure widgets,
// since there is an infinite variety of widgets that could exist.
// Currently they're broken out based on their special role in VCV Rack,
// but also based on what parameters it takes to describe them.
// e.g. a Label needs 'text', whereas a Decoration is defined only by its class.
// Attempting to flesh out the RDF representationit might give some hints.

#[derive(Debug)]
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
    Parameter {
        name: String,
        class_name: String,
    },
    Light {
        name: String,
        class_name: String,
    },
    Panel {
        bounds: WidgetBounds,
        widgets: Vec<PlacedWidget>,
        surface_texture: TRef<SurfaceTexture>,
    },
}

impl Widget {
    pub fn type_name(&self) -> &'static str {
        match self {
            Widget::Label { .. } => "Label",
            Widget::Decoration { .. } => "Decoration",
            Widget::Input { .. } => "Input",
            Widget::Output { .. } => "Output",
            Widget::Parameter { .. } => "Parameter",
            Widget::Light { .. } => "Light",
            Widget::Panel { .. } => "Panel",
        }
    }
}
