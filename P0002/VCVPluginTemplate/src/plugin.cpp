#include <cmath>
#include "plugin.hpp"

//// MyModule

struct TimeKeeper {
	long sampleNumber[rack::engine::PORT_MAX_CHANNELS];
};

struct MyModule : Module {
	enum ParamIds {
		NUM_PARAMS
	};
	enum InputIds {
		GATE,
		NUM_INPUTS
	};
	enum OutputIds {
		OUT0,
		NUM_OUTPUTS
	};
	enum LightIds {
		NUM_LIGHTS
	};

	struct ConstructionParams {
	};
	
	MyModule(const ConstructionParams& params) {
		config(NUM_PARAMS, NUM_INPUTS, NUM_OUTPUTS, NUM_LIGHTS);
	}

	static constexpr float pi = std::acos(0.0) * 2;
	static constexpr float two_pi = std::acos(0.0) * 4;
	static constexpr float subsampleOffsets[] = {-0.4, -0.1, 0.1, 0.4};
	static constexpr size_t subsampleCount = sizeof(subsampleOffsets) / sizeof(float);

	// Gate variables
	float gateValuePrevious[rack::engine::PORT_MAX_CHANNELS];
	bool gateTriggered[rack::engine::PORT_MAX_CHANNELS];
	
	TimeKeeper noteclock;
	
	void process(const ProcessArgs& args) override {
		int channelCount = inputs[GATE].getChannels(); // Because 'gate' is our primary input
		// Update gate
		for( int channel=0; channel<channelCount; ++channel ) {
			float gateValue = inputs[GATE].getVoltage(channel);
			gateTriggered[channel] = gateValuePrevious[channel] <= 0 && gateValue > 0;
			gateValuePrevious[channel] = gateValue;
		}

		// Update noteclock
		for( int channel=0; channel<channelCount; ++channel ) {
			noteclock.sampleNumber[channel] = gateTriggered[channel] ? 0 : noteclock.sampleNumber[channel] + 1;
		}

		// Update out0
		for( int channel=0; channel<channelCount; ++channel ) {
			float value = 0;
			for( auto offset : subsampleOffsets ) {
				float phase = (noteclock.sampleNumber[channel] + offset) * 440.f / args.sampleRate;
				value += std::sin(phase * two_pi);
			}
			outputs[OUT0].setVoltage(value / subsampleCount, channel);
		}
	}
};

struct MyModuleWidget : ModuleWidget {
	struct ConstructionParams {
		std::string panelSvgPath;
	};
	MyModuleWidget(MyModule* module, const ConstructionParams &params) {
		setModule(module);
		setPanel(APP->window->loadSvg(asset::plugin(pluginInstance, params.panelSvgPath)));

		// Screws to make sure our device doesn't fall off the rack
		addChild(createWidget<ScrewSilver>(Vec(RACK_GRID_WIDTH, 0)));
		addChild(createWidget<ScrewSilver>(Vec(box.size.x - 2 * RACK_GRID_WIDTH, 0)));
		addChild(createWidget<ScrewSilver>(Vec(RACK_GRID_WIDTH, RACK_GRID_HEIGHT - RACK_GRID_WIDTH)));
		addChild(createWidget<ScrewSilver>(Vec(box.size.x - 2 * RACK_GRID_WIDTH, RACK_GRID_HEIGHT - RACK_GRID_WIDTH)));

		
		//addParam(createParamCentered<RoundBlackKnob>(mm2px(Vec(15.24, 46.063)), module, MyModule::PITCH_PARAM));

		//addInput(createInputCentered<PJ301MPort>(mm2px(Vec(15.24, 77.478)), module, MyModule::PITCH_INPUT));
		//addInput(createInputCentered<PJ301MPort>(mm2px(Vec(15.24, 60.478)), module, MyModule::RESET_INPUT));

		//addOutput(createOutputCentered<PJ301MPort>(mm2px(Vec(box.size.x * 1.f / 3.f, 108.713)), module, MyModule::LEFT_OUTPUT));
		//addOutput(createOutputCentered<PJ301MPort>(mm2px(Vec(box.size.x * 2.f / 3.f, 108.713)), module, MyModule::RIGHT_OUTPUT));

		//addParam(createParamCentered<RoundBlackKnob>(mm2px(Vec(15, 80)), module, MyModule::STEREO_DETUNE_PARAM));

		//addOutput(createOutputCentered<PJ301MPort>(mm2px(Vec(10, 108.713)), module, MyModule::LEFT_OUTPUT));
		//addOutput(createOutputCentered<PJ301MPort>(mm2px(Vec(20, 108.713)), module, MyModule::RIGHT_OUTPUT));

		//addChild(createLightCentered<MediumLight<RedLight>>(mm2px(Vec(15.24, 25.81)), module, MyModule::BLINK_LIGHT));

		addInput(createInputCentered<PJ301MPort>(mm2px(Vec(15.24, 77.478)), module, MyModule::GATE));
		addOutput(createOutputCentered<PJ301MPort>(mm2px(Vec(20, 108.713)), module, MyModule::OUT0));
	}
};


template <typename TModule, typename TModuleWidget>
plugin::Model* createMyModel(const std::string &slug, const typename TModule::ConstructionParams &moduleParams, const typename TModuleWidget::ConstructionParams &widgetParams) {
	struct TModel : plugin::Model {
		const typename TModule::ConstructionParams moduleParams;
		const typename TModuleWidget::ConstructionParams widgetParams;
		TModel(
			const std::string &slug,
			const typename TModule::ConstructionParams &moduleParams,
			const typename TModuleWidget::ConstructionParams &widgetParams
		) : moduleParams(moduleParams), widgetParams(widgetParams) {
			this->slug = slug;
		}
		engine::Module* createModule() override {
			engine::Module* m = new TModule(moduleParams);
			m->model = this;
			return m;
		}
		app::ModuleWidget* createModuleWidget() override {
			TModule* m = new TModule(moduleParams);
			m->engine::Module::model = this;
			app::ModuleWidget* mw = new TModuleWidget(m, widgetParams);
			mw->model = this;
			return mw;
		}
		app::ModuleWidget* createModuleWidgetNull() override {
			app::ModuleWidget* mw = new TModuleWidget(nullptr, widgetParams);
			mw->model = this;
			return mw;
		}
	};

	plugin::Model* o = new TModel(slug, moduleParams, widgetParams);
	o->slug = slug;
	return o;
}


//// Models


Model *myModel1 = createMyModel<MyModule, MyModuleWidget>("SG2100TPModel1", {}, {"res/MyModule.svg"});
//Model *secondModuleModel = createMyModel<MyModule, MyModuleWidget>("MySecondModule", "res/MyAlternateModule.svg");

//// Plugin


// This looks unnecessary, but isn't!
// It get referenced from outside somewhere.

Plugin *pluginInstance;

void init(Plugin* p) {
	pluginInstance = p;

	// Add modules here
	p->addModel(myModel1);
	//p->addModel(secondModuleModel);

	// Any other plugin initialization may go here.
	// As an alternative, consider lazy-loading assets and lookup tables when your module is created to reduce startup times of Rack.
}
