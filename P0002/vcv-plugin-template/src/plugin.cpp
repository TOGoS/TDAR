#include <cmath>
#include "plugin.hpp"

//// MyModule

struct MyModule : Module {
	enum ParamIds {
		PITCH_PARAM,
		STEREO_DETUNE_PARAM,
		NUM_PARAMS
	};
	enum InputIds {
		PITCH_INPUT,
		RESET_INPUT,
		NUM_INPUTS
	};
	enum OutputIds {
		LEFT_OUTPUT,
		RIGHT_OUTPUT,
		NUM_OUTPUTS
	};
	enum LightIds {
		BLINK_LIGHT,
		NUM_LIGHTS
	};

	long sampleNum = 0;
	long phaseStartSampleNum = 0;
	float phase = 0.0f;
	float blinkPhase = 0.0f;
	float prevResetValue = 0.0f;

	MyModule() {
		config(NUM_PARAMS, NUM_INPUTS, NUM_OUTPUTS, NUM_LIGHTS);
		configParam(PITCH_PARAM, 0.f, 1.f, 0.f, "");
		configParam(STEREO_DETUNE_PARAM, -100.f, +100.f, 0.f, "stereo detune", "cents");
	}

	float saw(float i) {
		i = i - floor(i);
		return -1 + i*2;
	}

	float oversampledSaw(float i, float sampleLength) {
		float eighth = sampleLength / 8;
		return (saw(i - 3*eighth) + saw(i - 1*eighth) + saw(i + 1*eighth) + saw(i + 3*eighth)) / 4;
	}

	float sawSample(float freq, long sampleNum, long sampleRate) {
		float phase = freq * (sampleNum - phaseStartSampleNum) / sampleRate;
		return oversampledSaw(phase, freq / sampleRate);
	}

	float centsToDetuneFactor(float cents) {
		return pow(2, cents / 1200.f);
	}

	float detune(float freq, float cents) {
		return freq * centsToDetuneFactor(cents);
	}

	float amplitudeToDecibels(float a) {
		return 20.f * log10(a);
	}

	float decibelsToAmplitude(float d) {
		return pow(10.f, d / 20.f);
	}

	int unisonVoiceCount = 2;
	float unisonVoice1DetuneCents = 2;
	float unisonVoiceNDetuneCents = 1;
	float unisonVoice1AmplitudeDb = -3;
	float unisonVoiceNAmplitudeDb = -3;
	float stereoDetuneCents = 5;
	
	float unisonVoice1DetuneFactor;
	float unisonVoiceNDetuneFactor;
	float unisonVoice1AmplitudeFactor;
	float unisonVoiceNAmplitudeFactor;
	float stereoDetuneFactor;

	float getOutputValue(float freq, float sampleRate) {
		float amp = 1;
		float val = amp * sawSample(detune(freq, 0), sampleNum, sampleRate);
		float unisonSubFreq = freq / unisonVoice1DetuneFactor;
		float unisonSuperFreq = freq * unisonVoice1DetuneFactor;
		float unisonAmp = amp * unisonVoice1AmplitudeFactor;
		for( int i=0; i<unisonVoiceCount; ++i ) {
			val += unisonAmp * sawSample(unisonSubFreq, sampleNum, sampleRate);
			val += unisonAmp * sawSample(unisonSuperFreq, sampleNum, sampleRate);
			unisonAmp *= unisonVoiceNAmplitudeFactor;
			unisonSubFreq /= unisonVoiceNDetuneFactor;
			unisonSuperFreq *= unisonVoiceNDetuneFactor;
		}
		return val;
	}
	
	void process(const ProcessArgs& args) override {
		float reset = inputs[RESET_INPUT].getVoltage();
		if( prevResetValue <= 0 && reset > 0 ) {
			phaseStartSampleNum = sampleNum;
		}

		stereoDetuneCents = params[STEREO_DETUNE_PARAM].getValue();
		
		float pitch = params[PITCH_PARAM].getValue();
		pitch += inputs[PITCH_INPUT].getVoltage();
		pitch = clamp(pitch, -4.f, 4.f);
		float freq = dsp::FREQ_C4 * std::pow(2.f, pitch);

		// cents to detune factor:
		// 2f64.powf(self.cents as f64 / 1200.0)

		unisonVoice1DetuneFactor = centsToDetuneFactor(unisonVoice1DetuneCents);
		unisonVoiceNDetuneFactor = centsToDetuneFactor(unisonVoiceNDetuneCents);
		unisonVoice1AmplitudeFactor = decibelsToAmplitude(unisonVoice1AmplitudeDb);
		unisonVoiceNAmplitudeFactor = decibelsToAmplitude(unisonVoiceNAmplitudeDb);
		stereoDetuneFactor = centsToDetuneFactor(stereoDetuneCents);

		outputs[LEFT_OUTPUT].setVoltage(5.f * getOutputValue(freq * stereoDetuneFactor, args.sampleRate));
		outputs[RIGHT_OUTPUT].setVoltage(5.f * getOutputValue(freq / stereoDetuneFactor, args.sampleRate));

		//phase += freq * args.sampleTime;
		//if( phase >= 0.5f ) phase -= 1.f;
		//
		//float sine = std::sin(2.f * M_PI * phase);
		//outputs[SINE_OUTPUT].setVoltage(5.f * sine);

		blinkPhase += args.sampleTime;
		if( blinkPhase >= 1.f ) blinkPhase -= 1.f;
		lights[BLINK_LIGHT].setBrightness(blinkPhase);

		prevResetValue = reset;
		++sampleNum;
	}
};

struct MyModuleWidget : ModuleWidget {
	MyModuleWidget(MyModule* module, const std::string &panelSvgPath) {
		setModule(module);
		setPanel(APP->window->loadSvg(asset::plugin(pluginInstance, panelSvgPath)));

		addChild(createWidget<ScrewSilver>(Vec(RACK_GRID_WIDTH, 0)));
		addChild(createWidget<ScrewSilver>(Vec(box.size.x - 2 * RACK_GRID_WIDTH, 0)));
		addChild(createWidget<ScrewSilver>(Vec(RACK_GRID_WIDTH, RACK_GRID_HEIGHT - RACK_GRID_WIDTH)));
		addChild(createWidget<ScrewSilver>(Vec(box.size.x - 2 * RACK_GRID_WIDTH, RACK_GRID_HEIGHT - RACK_GRID_WIDTH)));

		addParam(createParamCentered<RoundBlackKnob>(mm2px(Vec(15.24, 46.063)), module, MyModule::PITCH_PARAM));

		addInput(createInputCentered<PJ301MPort>(mm2px(Vec(15.24, 77.478)), module, MyModule::PITCH_INPUT));
		addInput(createInputCentered<PJ301MPort>(mm2px(Vec(15.24, 60.478)), module, MyModule::RESET_INPUT));

		//addOutput(createOutputCentered<PJ301MPort>(mm2px(Vec(box.size.x * 1.f / 3.f, 108.713)), module, MyModule::LEFT_OUTPUT));
		//addOutput(createOutputCentered<PJ301MPort>(mm2px(Vec(box.size.x * 2.f / 3.f, 108.713)), module, MyModule::RIGHT_OUTPUT));

		addParam(createParamCentered<RoundBlackKnob>(mm2px(Vec(15, 80)), module, MyModule::STEREO_DETUNE_PARAM));
		
		addOutput(createOutputCentered<PJ301MPort>(mm2px(Vec(10, 108.713)), module, MyModule::LEFT_OUTPUT));
		addOutput(createOutputCentered<PJ301MPort>(mm2px(Vec(20, 108.713)), module, MyModule::RIGHT_OUTPUT));

		addChild(createLightCentered<MediumLight<RedLight>>(mm2px(Vec(15.24, 25.81)), module, MyModule::BLINK_LIGHT));
	}
};

template <class TModule, class TModuleWidget>
plugin::Model* createMyModel(const std::string &slug, const std::string &panelSvgPath) {
	struct TModel : plugin::Model {
		const std::string panelSvgPath;
		TModel(const std::string &slug, const std::string &panelSvgPath) : panelSvgPath(panelSvgPath) {
			this->slug = slug;
		}
		engine::Module* createModule() override {
			engine::Module* m = new TModule;
			m->model = this;
			return m;
		}
		app::ModuleWidget* createModuleWidget() override {
			TModule* m = new TModule;
			m->engine::Module::model = this;
			app::ModuleWidget* mw = new TModuleWidget(m, panelSvgPath);
			mw->model = this;
			return mw;
		}
		app::ModuleWidget* createModuleWidgetNull() override {
			app::ModuleWidget* mw = new TModuleWidget(NULL, panelSvgPath);
			mw->model = this;
			return mw;
		}
	};

	plugin::Model* o = new TModel(slug, panelSvgPath);
	o->slug = slug;
	return o;
}


//// Models


Model *firstModuleModel = createMyModel<MyModule, MyModuleWidget>("MyFirstModule", "res/MyModule.svg");
Model *secondModuleModel = createMyModel<MyModule, MyModuleWidget>("MySecondModule", "res/MyAlternateModule.svg");

//// Plugin


// This looks unnecessary, but isn't!
// It get referenced from outside somewhere.

Plugin *pluginInstance;

void init(Plugin* p) {
	pluginInstance = p;

	// Add modules here
	p->addModel(firstModuleModel);
	p->addModel(secondModuleModel);

	// Any other plugin initialization may go here.
	// As an alternative, consider lazy-loading assets and lookup tables when your module is created to reduce startup times of Rack.
}
