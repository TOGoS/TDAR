#include "plugin.hpp"
#include "logger.hpp"

struct SG2100P0003Module1 : Module {
	enum ParamIds {
		PITCH_PARAM,
		NUM_PARAMS
	};
	enum InputIds {
		PITCH_INPUT,
		NUM_INPUTS
	};
	enum OutputIds {
		SINE_OUTPUT,
		NUM_OUTPUTS
	};
	enum LightIds {
		BLINK_LIGHT,
		NUM_LIGHTS
	};

	SG2100P0003Module1() {
		config(NUM_PARAMS, NUM_INPUTS, NUM_OUTPUTS, NUM_LIGHTS);
		configParam(PITCH_PARAM, 0.f, 1.f, 0.f, "");
	}

	void process(const ProcessArgs& args) override {
	}
};

// Cheating by reaching for files in another prototype folder.
// Reason: P0003 is prototyping area for P0002 stuff.
// Should either:
// - copy the files over
// - put this whole thing inside P0002
// - not worry about it (going with this for now)

#include "../../P0002/VCVPluginTemplate/src/sg2100/vcv/helpers.hpp"
#include "../../P0002/VCVPluginTemplate/src/sg2100/vcv/PortFrame.hpp"

extern std::shared_ptr<Svg> m1PanelSvg; // Actually intern lol

struct SG2100P0003Module1Widget : ModuleWidget {
	SG2100P0003Module1Widget(SG2100P0003Module1* module) {
		setModule(module);
		//setPanel(APP->window->loadSvg(asset::plugin(pluginInstance, "res/SG2100P0003Panel1.svg")));
		setPanel(m1PanelSvg);

		addChild(createWidget<ScrewSilver>(Vec(RACK_GRID_WIDTH, 0)));
		addChild(createWidget<ScrewSilver>(Vec(box.size.x - 2 * RACK_GRID_WIDTH, 0)));
		addChild(createWidget<ScrewSilver>(Vec(RACK_GRID_WIDTH, RACK_GRID_HEIGHT - RACK_GRID_WIDTH)));
		addChild(createWidget<ScrewSilver>(Vec(box.size.x - 2 * RACK_GRID_WIDTH, RACK_GRID_HEIGHT - RACK_GRID_WIDTH)));

		addParam(createParamCentered<RoundBlackKnob>(mm2px(Vec(15.24, 46.063)), module, SG2100P0003Module1::PITCH_PARAM));

		addInput(createInputCentered<PJ301MPort>(mm2px(Vec(15.24, 77.478)), module, SG2100P0003Module1::PITCH_INPUT));

		using PortFrame = sg2100::vcv::PortFrame;
		
		// Maybe this will work?
		addChild(sg2100::vcv::centerWidget(Vec(45,332), new PortFrame(PortFrame::defaultOutBgColor(), "Outy", PortFrame::defaultOutTextColor())));
		addOutput(createOutputCentered<PJ301MPort>(Vec(45,332), module, SG2100P0003Module1::SINE_OUTPUT));
		
		addChild(createLightCentered<MediumLight<RedLight>>(mm2px(Vec(15.24, 25.81)), module, SG2100P0003Module1::BLINK_LIGHT));
	}
};

#define NSVG_ARGB(a, r, g, b) (((unsigned int)r) | ((unsigned int)g << 8) | ((unsigned int)b << 16) | ((unsigned int)a << 24))

class SG2100_NSVG_PathBuilder {
protected:
	std::vector<float> pointData;
public:
	SG2100_NSVG_PathBuilder(float x0, float y0) {
		this->addPoint(x0, y0);
	}
protected:
	void addPoint(float x, float y) {
		this->pointData.push_back(x);
		this->pointData.push_back(y);
	}
public:
	void lineTo(float x, float y) {
		float px = this->pointData[this->pointData.size()-2];
		float py = this->pointData[this->pointData.size()-1];
		float dx = x - px;
		float dy = y - py;
		this->addPoint(px + dx/3.0f, py + dy/3.0f);
		this->addPoint( x - dx/3.0f,  y - dy/3.0f);
		this->addPoint( x          ,  y          );
	}
	void cubicBezTo(float cpx1, float cpy1, float cpx2, float cpy2, float x, float y) {
		this->addPoint(cpx1, cpy1);
		this->addPoint(cpx2, cpy2);
		this->addPoint(x, y);		
	}
	/** Return a newly-allocated float[] of teh points */
	float *toPointData() const {
		float *pointArray = new float[this->pointData.size()];
		DEBUG("Copying %zu floats of point data", this->pointData.size());
		std::copy(this->pointData.begin(), this->pointData.end(), pointArray);
		return pointArray;
	}
	NSVGpath *toNsvgPath() {
		NSVGpath *path = new NSVGpath();
		size_t coordCount = this->pointData.size();
		path->pts = this->toPointData();
		path->npts = coordCount / 2;
		path->closed = true; // Well, not necessarily?
		path->next = nullptr;
		
		path->bounds[0] = std::numeric_limits<float>::infinity();
		path->bounds[1] = std::numeric_limits<float>::infinity();
		path->bounds[2] = -std::numeric_limits<float>::infinity();
		path->bounds[3] = -std::numeric_limits<float>::infinity();
		for( size_t p=0; p<coordCount; p += 2 ) {
			float px = path->pts[p+0];
			float py = path->pts[p+1];
			path->bounds[0] = std::min( path->bounds[0], px );
			path->bounds[1] = std::min( path->bounds[1], py );
			path->bounds[2] = std::max( path->bounds[2], px );
			path->bounds[3] = std::max( path->bounds[3], py );
		}

		DEBUG("RetuShape with %d points; path bounds: %f,%f,%f,%f", path->npts, path->bounds[0], path->bounds[1], path->bounds[2], path->bounds[3]);

		return path;
	}
};

/*
static uint32_t sg_argb_encode(float a, float r, float g, float b) {
	return
		((uint32_t)(a * 255) << 24) |
		((uint32_t)(r * 255) << 16) |
		((uint32_t)(g * 255) << 8) |
		((uint32_t)(b * 255) << 0);
}
*/

uint8_t clampColorComponent(float value) {
	int v = std::round(value * 255);
	return (uint8_t)std::max(0, std::min(v, 255));
}

std::shared_ptr<Svg> makeBlankPanelSvg(float width, float height) {
	SG2100_NSVG_PathBuilder pb(0, 0);
	pb.lineTo(width, 0     );
	pb.lineTo(width, height);
	pb.lineTo(    0, height);
	pb.lineTo(    0, 0     );

	NSVGpath *path = pb.toNsvgPath();

	NSVGshape *shape = new NSVGshape();
	//memset(shape, 0, sizeof(NSVGshape));
	float opacity = 0.75f;
	shape->fill.type = NSVG_PAINT_COLOR;
	shape->fill.color = NSVG_ARGB(clampColorComponent(opacity),20,15,15);
	shape->fillRule = NSVG_FILLRULE_NONZERO;
	shape->flags = NSVG_FLAGS_VISIBLE;
	shape->opacity = opacity;
	shape->bounds[0] = 0;
	shape->bounds[1] = 0;
	shape->bounds[2] = width;
	shape->bounds[3] = height;
	shape->paths = path;
	
	NSVGimage *image = new NSVGimage();
	image->width = width;
	image->height = height;
	image->shapes = shape;
	
	Svg *svg = new Svg;
	svg->handle = image;
	return std::shared_ptr<Svg>(svg);
}

std::shared_ptr<Svg> m1PanelSvg = makeBlankPanelSvg(90, 380);

Model* modelSG2100P0003M1 = createModel<SG2100P0003Module1, SG2100P0003Module1Widget>("SG2100-P0003-M1");
