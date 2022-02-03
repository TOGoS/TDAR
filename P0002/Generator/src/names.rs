// RDF syntax and basic types
pub const RDF_TYPE: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
pub const BOOLEAN: &str = "http://www.w3.org/2001/XMLSchema#boolean";
pub const FIRST: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#first";
pub const NIL: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#nil"; // As in empty list
pub const REST: &str = "http://www.w3.org/1999/02/22-rdf-syntax-ns#rest";

// Dublin Core
pub const DC_TITLE: &str = "http://purl.org/dc/terms/title";
pub const DC_DESCRIPTION: &str = "http://purl.org/dc/terms/description";

// SynthGen Variables
pub const SAMPLE_RATE: &str = "http://ns.nuke24.net/SynthGen2100/Variables/SampleRate";
pub const A4_PITCH: &str = "http://ns.nuke24.net/SynthGen2100/Variables/A4Pitch";
pub const C4_PITCH: &str = "http://ns.nuke24.net/SynthGen2100/Variables/C4Pitch";
pub const CMINUS1_PITCH: &str = "http://ns.nuke24.net/SynthGen2100/Variables/CMinus1Pitch"; // Midi note 0
pub const PI: &str = "http://ns.nuke24.net/TOGVM/Constants/Pi";
pub const E: &str = "http://ns.nuke24.net/TOGVM/Constants/E";
pub const TRUE: &str = "http://ns.nuke24.net/TOGVM/Constants/True";
pub const FALSE: &str = "http://ns.nuke24.net/TOGVM/Constants/False";

pub const DEVICE: &str = "http://ns.nuke24.net/SynthGen2100/Device";

// Component types
pub const BUFFER_COMPONENT: &str = "http://ns.nuke24.net/SynthGen2100/Component/Buffer";
pub const INPUT_COMPONENT: &str = "http://ns.nuke24.net/SynthGen2100/Component/Input";
pub const PARAM_COMPONENT: &str = "http://ns.nuke24.net/SynthGen2100/Component/Parameter";
pub const OUTPUT_COMPONENT: &str = "http://ns.nuke24.net/SynthGen2100/Component/Output";
pub const INDICATOR_COMPONENT: &str = "http://ns.nuke24.net/SynthGen2100/Component/Indicator";

// Component attriobutes
pub const COMPONENT_CHANNEL_COUNT_EXPRESSION: &str =
    "http://ns.nuke24.net/SynthGen2100/Component/channelCountExpression";
pub const COMPONENT_VALUE_EXPRESSION: &str =
    "http://ns.nuke24.net/SynthGen2100/Component/valueExpression";
pub const COMPONENT_SIGNAL_TYPE: &str = "http://ns.nuke24.net/SynthGen2100/Component/signalType";
pub const COMPONENT_NAME: &str = "http://ns.nuke24.net/SynthGen2100/Component/name";
pub const COMPONENT_IS_POLYPHONIC: &str =
    "http://ns.nuke24.net/SynthGen2100/Component/isPolyphonic";
pub const PARAM_MIN_VALUE: &str = "http://ns.nuke24.net/SynthGen2100/Component/minValue";
pub const PARAM_MAX_VALUE: &str = "http://ns.nuke24.net/SynthGen2100/Component/maxValue";
pub const PARAM_DEFAULT_VALUE: &str = "http://ns.nuke24.net/SynthGen2100/Component/defaultValue";
pub const PARAM_UNIT_POSTFIX: &str = "http://ns.nuke24.net/SynthGen2100/Component/unitPostfix";

// Attributes
pub const DEVICE_COMPONENTS: &str = "http://ns.nuke24.net/SynthGen2100/Device/components";

// Signal types
pub const ST_UNITLESS: &str = "http://ns.nuke24.net/SynthGen2100/Signal/Analog/Unitless";
pub const ST_UNIT_PER_OCTAVE: &str =
    "http://ns.nuke24.net/SynthGen2100/Signal/Analog/UnitPerOctave";
pub const ST_UNIT_UNIPOLAR_CV: &str =
    "http://ns.nuke24.net/SynthGen2100/Signal/Analog/UnitUnipolarCV";
pub const ST_UNIT_BIPOLAR_CV: &str =
    "http://ns.nuke24.net/SynthGen2100/Signal/Analog/UnitBipolarCV";
pub const ST_HALF_UNIT_BIPOLAR_CV: &str =
    "http://ns.nuke24.net/SynthGen2100/Signal/Analog/HalfUnitBipolarCV";
pub const ST_DECIBELS: &str = "http://ns.nuke24.net/SynthGen2100/Signal/Analog/Decibels";
pub const ST_AUDIO_OR_BIPOLAR_CV: &str =
    "http://ns.nuke24.net/SynthGen2100/Signal/Analog/AudioOrBipolarCV";
pub const ST_UNIT_BRIGHTNESS: &str =
    "http://ns.nuke24.net/SynthGen2100/Signal/Analog/UnitBrightness";

// VCV stuff
pub const VCV_PLUGIN: &str = "http://ns.nuke24.net/SynthGen2100/VCVRack/Plugin";
pub const VCV_SLUG: &str = "http://ns.nuke24.net/SynthGen2100/VCVRack/slug";
pub const VCV_BRAND_NAME: &str = "http://ns.nuke24.net/SynthGen2100/VCVRack/brandName";
pub const VCV_VERSION: &str = "http://ns.nuke24.net/SynthGen2100/VCVRack/version";
pub const VCV_PLUGIN_MODELS: &str = "http://ns.nuke24.net/SynthGen2100/VCVRack/Plugin/models";
pub const VCV_MODEL: &str = "http://ns.nuke24.net/SynthGen2100/VCVRack/Model";
pub const VCV_MODEL_DEVICE: &str = "http://ns.nuke24.net/SynthGen2100/VCVRack/Model/device";
pub const VCV_MODEL_PANEL: &str = "http://ns.nuke24.net/SynthGen2100/VCVRack/Model/panel";

// Widgets
pub const P0002_PANEL: &str = "http://ns.nuke24.net/SynthGen2100/Widget/P0002/Panel";
pub const VCV_WIDGET_PREFIX: &str = "http://ns.nuke24.net/SynthGen2100/Widget/VCV/";
pub const P0002_WIDGET_PREFIX: &str = "http://ns.nuke24.net/SynthGen2100/Widget/P0002/";

// Widget attributes
pub const WIDGET_POSITION: &str = "http://ns.nuke24.net/SynthGen2100/Widget/position";
pub const WIDGET_BOUNDS: &str = "http://ns.nuke24.net/SynthGen2100/Widget/bounds";
pub const WIDGET_ROLE: &str = "http://ns.nuke24.net/SynthGen2100/Widget/role";
pub const WIDGET_NAME: &str = "http://ns.nuke24.net/SynthGen2100/Widget/name";
pub const WIDGET_TEXT: &str = "http://ns.nuke24.net/SynthGen2100/Widget/text";
pub const WIDGET_COMPONENTS: &str = "http://ns.nuke24.net/SynthGen2100/Widget/components";
pub const WIDGET_SURFACE_TEXTURE: &str = "http://ns.nuke24.net/SynthGen2100/Widget/surfaceTexture";

pub const WIDGET_ROLE_INPUT: &str = "http://ns.nuke24.net/SynthGen2100/Widget/Input";
pub const WIDGET_ROLE_OUTPUT: &str = "http://ns.nuke24.net/SynthGen2100/Widget/Output";
pub const WIDGET_ROLE_PARAMETER: &str = "http://ns.nuke24.net/SynthGen2100/Widget/Parameter";
pub const WIDGET_ROLE_INDICATOR: &str = "http://ns.nuke24.net/SynthGen2100/Widget/Indicator";
pub const WIDGET_ROLE_DECORATION: &str = "http://ns.nuke24.net/SynthGen2100/Widget/Decoration";
