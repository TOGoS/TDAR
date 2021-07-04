// Cheating by reaching for files in another prototype folder.
// Reason: P0003 is prototyping area for P0002 stuff.
// Should either:
// - copy the files over
// - put this whole thing inside P0002
// - not worry about it (going with this for now)

#include "../../P0002/VCVPluginTemplate/src/sg2100/vcv/PortFrame.hpp"
#include "../../P0002/VCVPluginTemplate/src/sg2100/vcv/helpers.hpp"
#include "../../P0002/VCVPluginTemplate/src/sg2100/vcv/nsvg.hpp"

#include <rack.hpp>

using namespace rack; // Trying to get away from using the entire thing, but there's a lot of stuff

// Declare the Plugin, defined in plugin.cpp
extern rack::Plugin* pluginInstance;

struct SG2100P0003M1 : rack::Module {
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

	SG2100P0003M1() {
		config(NUM_PARAMS, NUM_INPUTS, NUM_OUTPUTS, NUM_LIGHTS);
		configParam(PITCH_PARAM, 0.f, 1.f, 0.f, "");
	}

	void process(const ProcessArgs &args) override {
	}
};

extern std::shared_ptr<rack::Svg> m1PanelSvg; // Actually intern lol
extern std::shared_ptr<rack::Svg> m2PanelSvg; // Actually intern lol

struct SG2100P0003M1Widget : rack::app::ModuleWidget {
	SG2100P0003M1Widget(SG2100P0003M1* module) {
		namespace rcl = rack::componentlibrary;
		
		setModule(module);
		//setPanel(APP->window->loadSvg(asset::plugin(pluginInstance, "res/SG2100P0003Panel1.svg")));
		setPanel(m1PanelSvg);

		addChild(createWidget<rcl::ScrewSilver>(Vec(RACK_GRID_WIDTH, 0)));
		addChild(createWidget<rcl::ScrewSilver>(Vec(box.size.x - 2 * RACK_GRID_WIDTH, 0)));
		addChild(createWidget<rcl::ScrewSilver>(Vec(RACK_GRID_WIDTH, RACK_GRID_HEIGHT - RACK_GRID_WIDTH)));
		addChild(createWidget<rcl::ScrewSilver>(Vec(box.size.x - 2 * RACK_GRID_WIDTH, RACK_GRID_HEIGHT - RACK_GRID_WIDTH)));

		addParam(createParamCentered<rcl::RoundBlackKnob>(mm2px(Vec(15.24, 46.063)), module, SG2100P0003M1::PITCH_PARAM));

		addInput(createInputCentered<rcl::PJ301MPort>(mm2px(Vec(15.24, 77.478)), module, SG2100P0003M1::PITCH_INPUT));

		using PortFrame = sg2100::vcv::PortFrame;
		
		// Maybe this will work?
		addChild(sg2100::vcv::centerWidget(Vec(45,332), new PortFrame(PortFrame::defaultOutBgColor(), "Outy", PortFrame::defaultOutTextColor())));
		addOutput(createOutputCentered<rcl::PJ301MPort>(Vec(45,332), module, SG2100P0003M1::SINE_OUTPUT));
		
		addChild(createLightCentered<MediumLight<RedLight>>(mm2px(Vec(15.24, 25.81)), module, SG2100P0003M1::BLINK_LIGHT));
	}
};


float halfLifeToMaFilterWetness( float halfLifeSamples) {
	return
		halfLifeSamples <= 0 ? 0 :
		halfLifeSamples == std::numeric_limits<float>::infinity() ? 1 :
		std::pow(0.5f, 1.0f / halfLifeSamples);
}

float frequencyToMaFilterWetness( float frequency, float sampleRate ) {
	return halfLifeToMaFilterWetness(
		frequency == 0 ? std::numeric_limits<float>::infinity() :
		frequency == std::numeric_limits<float>::infinity() ? 0 :
		sampleRate / frequency
	);
}


struct MAFilter {
	float wetRatio = 0;
	float prevVal = 0;

	void init(float frequency, float sampleRate) {
		this->wetRatio = frequencyToMaFilterWetness(frequency, sampleRate);
	}

	/** Returns the low-pass-filtered value */
	inline float processLowPass(float input) {
		return prevVal = input * (1-this->wetRatio) + prevVal * this->wetRatio;
	}
};

/** Moviong-average-based filter */
struct SG2100P0003M2 : rack::Module {
	enum ParamIds {
		PARAM_LOWPASS_FREQ,
		PARAM_HIGHPASS_FREQ,
		PARAM_FREQUENCY_MULTIPLIER,
		PARAM_AMPLIFICATION,
		NUM_PARAMS
	};
	enum InputIds {
		IN_AUDIO,
		NUM_INPUTS
	};
	enum OutputIds {
		OUT_AUDIO,
		NUM_OUTPUTS
	};
	enum LightIds {
		NUM_LIGHTS
	};

	MAFilter lowPassFilter;
	MAFilter highPassFilter;

	SG2100P0003M2() {
		config(NUM_PARAMS, NUM_INPUTS, NUM_OUTPUTS, NUM_LIGHTS);
		configParam(PARAM_LOWPASS_FREQ, 0.0, 10000.0, 0.0, "Low-pass freq", "Hz");
		configParam(PARAM_HIGHPASS_FREQ, 0.0, 10000.0, 0.0, "High-pass freq", "Hz");
		configParam(PARAM_FREQUENCY_MULTIPLIER, 0.001, 1000.0, 1.0, "Frequency multiplier", "");
		configParam(PARAM_AMPLIFICATION, 0.0, 1000.0, 0.1, "Amplification", "");
	}

	uint8_t blockSampleOffset = 0;

	void initBlock(float sampleRate) {
		float freqMult = params[PARAM_FREQUENCY_MULTIPLIER].getValue();
		lowPassFilter .init(freqMult * params[PARAM_LOWPASS_FREQ].getValue(), sampleRate);
		highPassFilter.init(freqMult * params[PARAM_HIGHPASS_FREQ].getValue(), sampleRate);
		outputs[OUT_AUDIO].setChannels(1);
	}
	
	void process(const ProcessArgs &args) override {
		if( blockSampleOffset == (uint8_t)0 ) {
			initBlock(args.sampleRate);
		}

		float in = inputs[IN_AUDIO].getVoltageSum();
		float lowPassed = lowPassFilter.processLowPass(in) * params[PARAM_AMPLIFICATION].getValue();
		float lowPassed2 = highPassFilter.processLowPass(lowPassed);
		float bandPassed = lowPassed - lowPassed2;
		outputs[OUT_AUDIO].setVoltage(bandPassed);
		
		++this->blockSampleOffset;
	}

	void onSampleRateChange() override {
		blockSampleOffset = 0; // This will force an initBlock on next process()
	}
};

struct SG2100P0003M2Widget : rack::app::ModuleWidget {
	SG2100P0003M2Widget(SG2100P0003M2* module) {
		const float centerX = 45/2;
		namespace rcl = rack::componentlibrary;
		
		setModule(module);
		setPanel(m2PanelSvg);

		addChild(createWidget<rcl::ScrewSilver>(Vec(RACK_GRID_WIDTH, 0)));
		addChild(createWidget<rcl::ScrewSilver>(Vec(box.size.x - 2 * RACK_GRID_WIDTH, RACK_GRID_HEIGHT - RACK_GRID_WIDTH)));

		addParam(createParamCentered<rcl::RoundBlackKnob>(Vec(centerX, 45), module, SG2100P0003M2::PARAM_LOWPASS_FREQ));
		addParam(createParamCentered<rcl::RoundBlackKnob>(Vec(centerX, 90), module, SG2100P0003M2::PARAM_HIGHPASS_FREQ));
		addParam(createParamCentered<rcl::RoundBlackKnob>(Vec(centerX, 135), module, SG2100P0003M2::PARAM_FREQUENCY_MULTIPLIER));
		addParam(createParamCentered<rcl::RoundBlackKnob>(Vec(centerX, 180), module, SG2100P0003M2::PARAM_AMPLIFICATION));

		using PortFrame = sg2100::vcv::PortFrame;

		addInput(createInputCentered<rcl::PJ301MPort>(Vec(centerX,250), module, SG2100P0003M2::IN_AUDIO));
		
		// Maybe this will work?
		addChild(sg2100::vcv::centerWidget(Vec(centerX,332), new PortFrame(PortFrame::defaultOutBgColor(), "Out", PortFrame::defaultOutTextColor())));
		addOutput(createOutputCentered<rcl::PJ301MPort>(Vec(centerX,332), module, SG2100P0003M2::OUT_AUDIO));
	}
};


// Based on TRCFilter from Rack-SDK/include/dsp/filter.hpp
struct MAFilter2 {
	float c = 0.f;
	float inputValue;
	float lowPassValue;

	MAFilter2() {
		reset();
	}

	void reset() {
		inputValue = 0.f;
		lowPassValue = 0.f;
		c = 0;
	}

	/** Sets the cutoff angular frequency in radians.
	*/
	void setCutoff(float r) {
		r = std::max(r, 1/4294967296.0f);
		c = 2.f / r;
	}
	/** Sets the cutoff frequency.
	`f` is the ratio between the cutoff frequency and sample rate, i.e. f = f_c / f_s
	*/
	void setCutoffFreq(float f) {
		setCutoff(2.f * M_PI * f);
	}
	void process(float x) {
		float newLp = (x + inputValue - lowPassValue * (1 - c)) / (1 + c);
		
		inputValue = x;
		lowPassValue = newLp;
	}
	float getLowPassValue() {
		return lowPassValue;
	}
	float getHighPassValue() {
		return inputValue - lowPassValue;
	}
};



/** Moviong-average-based filter, take 2 */
struct SG2100P0003M3 : rack::Module {
	enum ParamIds {
		PARAM_LOWPASS_FREQ,
		PARAM_HIGHPASS_FREQ,
		PARAM_FREQUENCY_MULTIPLIER,
		PARAM_AMPLIFICATION,
		NUM_PARAMS
	};
	enum InputIds {
		IN_AUDIO,
		NUM_INPUTS
	};
	enum OutputIds {
		OUT_AUDIO,
		NUM_OUTPUTS
	};
	enum LightIds {
		NUM_LIGHTS
	};

	MAFilter2 lowPassFilter;
	MAFilter2 highPassFilter;

	SG2100P0003M3() {
		config(NUM_PARAMS, NUM_INPUTS, NUM_OUTPUTS, NUM_LIGHTS);
		configParam(PARAM_LOWPASS_FREQ, 0.0, 10000.0, 0.0, "Low-pass freq", "Hz");
		configParam(PARAM_HIGHPASS_FREQ, 0.0, 10000.0, 0.0, "High-pass freq", "Hz");
		configParam(PARAM_AMPLIFICATION, 0.0, 1000.0, 0.1, "Amplification", "");
	}

	uint8_t blockSampleOffset = 0;

	void initBlock(float sampleRate) {
		lowPassFilter .setCutoffFreq(params[PARAM_LOWPASS_FREQ].getValue() / sampleRate);
		highPassFilter.setCutoffFreq(params[PARAM_HIGHPASS_FREQ].getValue() / sampleRate);
		outputs[OUT_AUDIO].setChannels(1);
	}
	
	void process(const ProcessArgs &args) override {
		if( blockSampleOffset == (uint8_t)0 ) {
			initBlock(args.sampleRate);
		}

		float in = inputs[IN_AUDIO].getVoltageSum();
		lowPassFilter.process(in);
		float lowPassed = lowPassFilter.getLowPassValue();
		highPassFilter.process(lowPassed);
		float bandPassed = highPassFilter.getHighPassValue();
		outputs[OUT_AUDIO].setVoltage(bandPassed * params[PARAM_AMPLIFICATION].getValue());
		
		++this->blockSampleOffset;
	}

	void onSampleRateChange() override {
		blockSampleOffset = 0; // This will force an initBlock on next process()
	}
};

struct SG2100P0003M3Widget : rack::app::ModuleWidget {
	SG2100P0003M3Widget(SG2100P0003M3* module) {
		const float centerX = 45/2;
		namespace rcl = rack::componentlibrary;
		
		setModule(module);
		setPanel(m2PanelSvg);

		addChild(createWidget<rcl::ScrewSilver>(Vec(RACK_GRID_WIDTH, 0)));
		addChild(createWidget<rcl::ScrewSilver>(Vec(box.size.x - 2 * RACK_GRID_WIDTH, RACK_GRID_HEIGHT - RACK_GRID_WIDTH)));

		addParam(createParamCentered<rcl::RoundBlackKnob>(Vec(centerX, 45), module, SG2100P0003M3::PARAM_LOWPASS_FREQ));
		addParam(createParamCentered<rcl::RoundBlackKnob>(Vec(centerX, 90), module, SG2100P0003M3::PARAM_HIGHPASS_FREQ));
		addParam(createParamCentered<rcl::RoundBlackKnob>(Vec(centerX, 180), module, SG2100P0003M3::PARAM_AMPLIFICATION));

		using PortFrame = sg2100::vcv::PortFrame;

		addInput(createInputCentered<rcl::PJ301MPort>(Vec(centerX,250), module, SG2100P0003M2::IN_AUDIO));
		
		// Maybe this will work?
		addChild(sg2100::vcv::centerWidget(Vec(centerX,332), new PortFrame(PortFrame::defaultOutBgColor(), "Out", PortFrame::defaultOutTextColor())));
		addOutput(createOutputCentered<rcl::PJ301MPort>(Vec(centerX,332), module, SG2100P0003M3::OUT_AUDIO));
	}
};

float opacity = 0.75;

std::shared_ptr<Svg> m1PanelSvg = sg2100::vcv::makeBlankPanelSvg(90, 380, sg2100::vcv::nsvg::encodeArgb(opacity, 0.30, 0.15, 0.15));
std::shared_ptr<Svg> m2PanelSvg = sg2100::vcv::makeBlankPanelSvg(45, 380, sg2100::vcv::nsvg::encodeArgb(opacity, 0.25, 0.25, 0.15));
std::shared_ptr<Svg> m3PanelSvg = sg2100::vcv::makeBlankPanelSvg(45, 380, sg2100::vcv::nsvg::encodeArgb(opacity, 0.25, 0.20, 0.15));

rack::Model* modelSG2100P0003M1 = createModel<SG2100P0003M1, SG2100P0003M1Widget>("SG2100-P0003-M1");
rack::Model* modelSG2100P0003M2 = createModel<SG2100P0003M2, SG2100P0003M2Widget>("SG2100-P0003-M2");
rack::Model* modelSG2100P0003M3 = createModel<SG2100P0003M3, SG2100P0003M3Widget>("SG2100-P0003-M3");

rack::Plugin* pluginInstance;

void init(Plugin* p) {
	pluginInstance = p;

	// Add modules here
	p->addModel(modelSG2100P0003M1);
	p->addModel(modelSG2100P0003M2);
	p->addModel(modelSG2100P0003M3);

	// Any other plugin initialization may go here.
	// As an alternative, consider lazy-loading assets and lookup tables when your module is created to reduce startup times of Rack.
}
