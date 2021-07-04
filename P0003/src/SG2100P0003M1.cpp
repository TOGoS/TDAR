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

// Cheating by reaching for files in another prototype folder.
// Reason: P0003 is prototyping area for P0002 stuff.
// Should either:
// - copy the files over
// - put this whole thing inside P0002
// - not worry about it (going with this for now)

#include "../../P0002/VCVPluginTemplate/src/sg2100/vcv/helpers.hpp"
#include "../../P0002/VCVPluginTemplate/src/sg2100/vcv/PortFrame.hpp"
#include "../../P0002/VCVPluginTemplate/src/sg2100/vcv/nsvg.hpp"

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

std::shared_ptr<Svg> m1PanelSvg = sg2100::vcv::makeBlankPanelSvg(90, 380, sg2100::vcv::nsvg::encodeArgb(0.75, 0.3, 0.15, 0.15));

Model* modelSG2100P0003M1 = createModel<SG2100P0003Module1, SG2100P0003Module1Widget>("SG2100-P0003-M1");
