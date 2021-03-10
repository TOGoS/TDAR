#include <cmath>
#include "plugin.hpp"
#include "sg2100/createvcvmodel.hpp"
#include "sg2100/SubSampler.hpp"

//// MyModule

template <typename Value, size_t CHANNELS, size_t BUFSIZE>
struct ValueNode {
	Value buffer[CHANNELS][BUFSIZE];
	size_t currentSample = BUFSIZE-1;
	inline void step() {
		if( --currentSample > BUFSIZE ) currentSample = BUFSIZE-1;
	}
	inline void setCurrentValue(size_t channel, Value val) {
		buffer[channel][currentSample] = val;
	}
	/** Offset = how many samples back into the past? */
	inline Value getValue(size_t channel, size_t offset) const {
		return buffer[channel][(currentSample + offset) % BUFSIZE];
	}
};

#define FOREACH_CHANNEL(CVAR,CCOUNT) for( int CVAR=CCOUNT-1; CVAR >= 0; --CVAR )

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
		CHANNEL0_LIGHT,
		CHANNEL1_LIGHT,
		CHANNEL2_LIGHT,
		CHANNEL3_LIGHT,
		CHANNEL4_LIGHT,
		NUM_LIGHTS
	};

	struct ConstructionParams {
	};
	
	MyModule(const ConstructionParams& params) {
		config(NUM_PARAMS, NUM_INPUTS, NUM_OUTPUTS, NUM_LIGHTS);
	}

	static constexpr float pi = std::acos(0.0) * 2;
	static constexpr float two_pi = std::acos(0.0) * 4;

	ValueNode<float,rack::engine::PORT_MAX_CHANNELS,2> gateNode;
	ValueNode<float,rack::engine::PORT_MAX_CHANNELS,1> triggerNode;
	ValueNode<long,rack::engine::PORT_MAX_CHANNELS,1> noteclockNode;
	ValueNode<float,rack::engine::PORT_MAX_CHANNELS,1> out0Node;

	float subsampleOffsets[3] = {-0.33, 0, 0.33};
	
	void process(const ProcessArgs& args) override {
		int channelCount = inputs[GATE].getChannels(); // Because 'gate' is our primary input

		// Step all nodes forward one sample
		gateNode.step();
		triggerNode.step();
		noteclockNode.step();

		// Update node values.
		// Different nodes may have different channel counts, so they each get their own loop
		FOREACH_CHANNEL(channel,channelCount) gateNode.setCurrentValue(channel, inputs[GATE].getVoltage(channel));
		FOREACH_CHANNEL(channel,channelCount) triggerNode.setCurrentValue(channel, gateNode.getValue(channel, 0) > 0 && gateNode.getValue(channel, 1) <= 0 ? 1 : 0);
		FOREACH_CHANNEL(channel,channelCount) noteclockNode.setCurrentValue(channel, triggerNode.getValue(channel, 0) > 0 ? 0 : noteclockNode.getValue(channel, 1) + 1);
		FOREACH_CHANNEL(channel,channelCount) out0Node.setCurrentValue(channel, SubSampler::average(subsampleOffsets, 3, [this,channel,args](float subsampleOffset) {
			float phase = (noteclockNode.getValue(channel, 0) + subsampleOffset) * 440.f / args.sampleRate;
			return std::sin(phase * two_pi) * gateNode.getValue(channel, 0);
		}));
		
		// Update outputs
		outputs[OUT0].setChannels(channelCount);
		FOREACH_CHANNEL(channel,channelCount) outputs[OUT0].setVoltage(out0Node.getValue(channel, 0), channel);

		// For debuggin' -- not expecting Generator to emit this stuff
		lights[CHANNEL0_LIGHT].setBrightness(gateNode.getValue(0, 0));
		lights[CHANNEL1_LIGHT].setBrightness(gateNode.getValue(1, 0));
		lights[CHANNEL2_LIGHT].setBrightness(gateNode.getValue(2, 0));
		lights[CHANNEL3_LIGHT].setBrightness(gateNode.getValue(3, 0));
		lights[CHANNEL4_LIGHT].setBrightness(gateNode.getValue(4, 0));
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

		addChild(createLightCentered<MediumLight<RedLight>>(mm2px(Vec(5, 93)), module, MyModule::CHANNEL0_LIGHT));
		addChild(createLightCentered<MediumLight<RedLight>>(mm2px(Vec(10, 93)), module, MyModule::CHANNEL1_LIGHT));
		addChild(createLightCentered<MediumLight<RedLight>>(mm2px(Vec(15, 93)), module, MyModule::CHANNEL2_LIGHT));
		addChild(createLightCentered<MediumLight<RedLight>>(mm2px(Vec(20, 93)), module, MyModule::CHANNEL3_LIGHT));
		addChild(createLightCentered<MediumLight<RedLight>>(mm2px(Vec(25, 93)), module, MyModule::CHANNEL4_LIGHT));

		addInput(createInputCentered<PJ301MPort>(mm2px(Vec(15.24, 77.478)), module, MyModule::GATE));
		addOutput(createOutputCentered<PJ301MPort>(mm2px(Vec(20, 108.713)), module, MyModule::OUT0));
	}
};


//// Models


Model *myModel1 = sg2100::createVcvModel<MyModule, MyModuleWidget>("SG2100TPModel1", {}, {"res/MyModule.svg"});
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
