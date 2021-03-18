#include "plugin.hpp"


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

struct OutputPortSubPanel : TransparentWidget {
	std::shared_ptr<Font> font;
	
	OutputPortSubPanel() {
		// It seems our box.pos is actually the position (within its parent?),
		// so it doesn't make sense / has no effect to set it here:
		//this->box.pos = Vec(-15,-25);
		this->box.size = Vec(30, 50);

		// Built-in fonts:
		// res/fonts/DejaVuSans.ttf
		// res/fonts/ShareTechMono-Regular.ttf

		//font = APP->window->loadFont(asset::plugin(pluginInstance, "res/fonts/ShareTechMono-Regular.ttf"));
		//font = APP->window->loadFont(asset::system("res/fonts/ShareTechMono-Regular.ttf"));
		font = APP->window->loadFont(asset::system("res/fonts/DejaVuSans.ttf"));
	}

	void draw(const DrawArgs &args) override {
		nvgBeginPath(args.vg);
		nvgRoundedRect(args.vg, 0.5, 0.5, 29, 40, 3); // Attempt to match Grayscale components
		nvgFillColor(args.vg, nvgRGBA(0x21, 0x21, 0x21, 0xff));
		nvgFill(args.vg);

		nvgFontSize(args.vg, 8);
		nvgFontFaceId(args.vg, font->handle);
		nvgTextLetterSpacing(args.vg, 1);

		nvgBeginPath(args.vg);
		nvgTextAlign(args.vg, NVG_ALIGN_CENTER|NVG_ALIGN_MIDDLE);
		nvgFillColor(args.vg, nvgRGBA(0xe6, 0xe6, 0x6e, 0xff));

		nvgText(args.vg, 15, 7, "Out0", nullptr);
	}
};

struct SG2100P0003Module1Widget : ModuleWidget {
	SG2100P0003Module1Widget(SG2100P0003Module1* module) {
		setModule(module);
		setPanel(APP->window->loadSvg(asset::plugin(pluginInstance, "res/SG2100P0003Panel1.svg")));

		addChild(createWidget<ScrewSilver>(Vec(RACK_GRID_WIDTH, 0)));
		addChild(createWidget<ScrewSilver>(Vec(box.size.x - 2 * RACK_GRID_WIDTH, 0)));
		addChild(createWidget<ScrewSilver>(Vec(RACK_GRID_WIDTH, RACK_GRID_HEIGHT - RACK_GRID_WIDTH)));
		addChild(createWidget<ScrewSilver>(Vec(box.size.x - 2 * RACK_GRID_WIDTH, RACK_GRID_HEIGHT - RACK_GRID_WIDTH)));

		addParam(createParamCentered<RoundBlackKnob>(mm2px(Vec(15.24, 46.063)), module, SG2100P0003Module1::PITCH_PARAM));

		addInput(createInputCentered<PJ301MPort>(mm2px(Vec(15.24, 77.478)), module, SG2100P0003Module1::PITCH_INPUT));

		// Maybe this will work?
		addChild(createWidgetCentered<OutputPortSubPanel>(Vec(45,332)));
		addOutput(createOutputCentered<PJ301MPort>(Vec(45,332), module, SG2100P0003Module1::SINE_OUTPUT));

		
		addChild(createLightCentered<MediumLight<RedLight>>(mm2px(Vec(15.24, 25.81)), module, SG2100P0003Module1::BLINK_LIGHT));
	}
};


Model* modelSG2100P0003M1 = createModel<SG2100P0003Module1, SG2100P0003Module1Widget>("SG2100P0003M1");
