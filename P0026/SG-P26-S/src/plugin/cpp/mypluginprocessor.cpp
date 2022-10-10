//------------------------------------------------------------------------
// Copyright(c) 2021 SynthGen, LLC.
//------------------------------------------------------------------------

#include "mypluginprocessor.h"
#include "myplugincids.h"
#include "paraminfo.h"
#include "version.h"

#include "base/source/fstreamer.h"
#include "pluginterfaces/vst/ivstparameterchanges.h"

#include "public.sdk/source/vst/vstaudioprocessoralgo.h"

#include <sg2100/util/ssprintf.hpp>

using namespace Steinberg;

SG_PLUGIN_NAMESPACE_OPEN

float amplitudeToDecibels(float amplitude) {;
	return std::log10f(amplitude) * 20;
}
float decibelsToAmplitude(float decibels) {
	return std::powf(10, decibels / 20);
}

// #include <cmath> is unreliable at defining this, so...
static const double pi = 3.14159265358979323846;

//------------------------------------------------------------------------
// SG_PLUGIN_PROCESSOR_CLASS_NAME
//------------------------------------------------------------------------
SG_PLUGIN_PROCESSOR_CLASS_NAME::SG_PLUGIN_PROCESSOR_CLASS_NAME ()
{
	//--- set the wanted controller for our processor
	setControllerClass (controllerUid);

	this->octaveLimiter.downRate = 2;
	this->octaveLimiter.upRate = 2;
	this->octaveLimiter.rateDenominator = 0.01;
	this->octaveLimiter.minValue = octfreqParameterInfo.minOctaves;
	this->octaveLimiter.maxValue = octfreqParameterInfo.maxOctaves;
}

//------------------------------------------------------------------------
SG_PLUGIN_PROCESSOR_CLASS_NAME::~SG_PLUGIN_PROCESSOR_CLASS_NAME ()
{}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_PROCESSOR_CLASS_NAME::initialize (FUnknown* context)
{
	// Here the Plug-in will be instanciated
	
	//---always initialize the parent-------
	tresult result = AudioEffect::initialize (context);
	// if everything Ok, continue
	if (result != kResultOk)
	{
		return result;
	}

	//--- create Audio IO ------
	addAudioInput (STR16 ("Stereo In"), Steinberg::Vst::SpeakerArr::kStereo);
	addAudioOutput (STR16 ("Stereo Out"), Steinberg::Vst::SpeakerArr::kStereo);

	this->noiseGainBuffer.resize(16); // That should be enough!

	/* If you don't need an event bus, you can remove the next line */
	//addEventInput (STR16 ("Event In"), 1);

	return kResultOk;
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_PROCESSOR_CLASS_NAME::terminate ()
{
	// Here the Plug-in will be de-instanciated, last possibility to remove some memory!
	
	//---do not forget to call parent ------
	return AudioEffect::terminate ();
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_PROCESSOR_CLASS_NAME::setActive (TBool state)
{
	//--- called when the Plug-in is enable/disable (On/Off) -----
	return AudioEffect::setActive (state);
}

inline float flooredDivisionModulo(float dividend, float divisor) {
	return dividend - divisor * std::floor(dividend / divisor);
}

float randBp(float amplitude) {
	return (((float)std::rand() / RAND_MAX) * 2.0f - 1.0f) * amplitude;
}

template <typename SampleType>
void processAudio(SampleType **in, SampleType** out, int32 channelCount, int32 sampleCount, float *noiseGain, float intensity, float perSampleReleaseMultiplier) {
	for( int32 i=0; i<channelCount; ++i ) {
		float ng = noiseGain[i];
		SampleType *channelIn = in[i];
		SampleType *channelOut = out[i];
		for( int32 k=0; k < sampleCount; ++k ) {
			float input = (*channelIn++);

			float inputAbs = std::abs(input);
			ng = std::max(ng, inputAbs - 1);
			float adjusted = input + randBp(ng * intensity);
			if (std::abs(adjusted) > 1) adjusted = input + randBp(ng * intensity);
			if (std::abs(adjusted) > 1) adjusted = input + randBp(ng * intensity);

			(*channelOut++) = adjusted;
			ng *= perSampleReleaseMultiplier;
		}
		noiseGain[i] = ng;
	}
}

/*
template<typename SampleValue>
class ProcessWorker {
	std::vector<SampleValue> gainValues;
	std::vector<SampleValue> frequencyValues;
	void initForNextBatch(int numSamples);

	void process(SampleValue **out, int numChannels, int numSamples);
};
*/

using Sample32 = float;//Steinberg::Vst::Sample32;
using Sample64 = double;//Steinberg::Vst::Sample64;

int32 updateGainSamples(float *samples, int32 offset, int32 endOffset, float targetDb0, float targetDb1, sg2100::util::SlewLimiter &limiter, float sampleRate) {
	float targetDbSlope = (targetDb1-targetDb0) / (endOffset-offset);
	float targetDb = targetDb0;
	while(offset < endOffset) {
		float db = limiter.update(targetDb, 1, sampleRate);
		samples[offset++] = decibelsToAmplitude(db);
		targetDb += targetDbSlope;
	}
	return offset;
}
int32 updateFrequencySamples(float *freqData, int32 offset, int32 endOffset, float targetOctave0, float targetOctave1, sg2100::util::SlewLimiter &limiter, float sampleRate) {
	float targetOctaveSlope = (targetOctave1-targetOctave0) / (endOffset-offset);
	float targetOctave = targetOctave0;
	while(offset < endOffset) {
		float oct = limiter.update(targetOctave, 1, sampleRate);
		freqData[offset++] = octfreqParameterInfo.rootFrequency * std::powf(2, oct);
		targetOctave += targetOctaveSlope;
	}
	return offset;
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_PROCESSOR_CLASS_NAME::process( Vst::ProcessData& data )
{
	if( data.numOutputs < 1 ) {
		// *shrug*
		return kResultOk;
	}
	
	Vst::IParameterChanges *paramChanges = data.inputParameterChanges;
	
	int32 numChannels = std::min(data.inputs[0].numChannels, data.outputs[0].numChannels);
	void **in  = getChannelBuffersPointer(processSetup, data.inputs[ 0]);
	void **out = getChannelBuffersPointer(processSetup, data.outputs[0]);

	if (paramChanges) {
		int32 numParamsChanged = paramChanges->getParameterCount();
		// for each parameter which are some changes in this audio block:
		for (int32 i = 0; i < numParamsChanged; i++) {
			Vst::IParamValueQueue* paramQueue = paramChanges->getParameterData(i);
			if (paramQueue) {
				Vst::ParamValue value;
				int32 sampleOffset = 0;
				int32 numPoints = paramQueue->getPointCount();
				switch (paramQueue->getParameterId()) {
				case PARAM_INTENSITY:
					for (int p = 0; p < numPoints; ++p) {
						paramQueue->getPoint(p, sampleOffset, value);
						this->intensity = value * 2;
					}
					break;
				case PARAM_RELEASE_TIME:
					for (int p = 0; p < numPoints; ++p) {
						paramQueue->getPoint(p, sampleOffset, value);
						this->releaseTime = std::max(value, 0.001);
					}
					break;
				}
			}
		}
	}

	// 0.1 = perSampleReleaseMultiplier ** releaseTimeSamples
	// perSampleReleaseMultiplier = 0.1 ** (1/releaseTimeSamples)

	float perSampleReleaseMultiplier = std::pow(0.1f, 1 / (this->releaseTime * this->processSetup.sampleRate));

	switch( data.symbolicSampleSize ) {
	case Steinberg::Vst::kSample32:
		processAudio<Sample32>((Sample32**)in, (Sample32**)out, numChannels, data.numSamples, this->noiseGainBuffer.data(), intensity, perSampleReleaseMultiplier);
		break;
	case Steinberg::Vst::kSample64:
		processAudio<Sample64>((Sample64**)in, (Sample64**)out, numChannels, data.numSamples, this->noiseGainBuffer.data(), intensity, perSampleReleaseMultiplier);
		break;
	default:
		throw std::runtime_error(sg2100::util::ssprintf("Unsupported sample size ID: %d", data.symbolicSampleSize));
	}
	
	return kResultOk;
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_PROCESSOR_CLASS_NAME::setupProcessing (Vst::ProcessSetup& newSetup)
{
	//--- called before any processing ----
	return AudioEffect::setupProcessing (newSetup);
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_PROCESSOR_CLASS_NAME::canProcessSampleSize (int32 symbolicSampleSize)
{
	// by default kSample32 is supported
	if (symbolicSampleSize == Vst::kSample32)
		return kResultTrue;

	// disable the following comment if your processing support kSample64
	/* if (symbolicSampleSize == Vst::kSample64)
		return kResultTrue; */

	return kResultFalse;
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_PROCESSOR_CLASS_NAME::setState (IBStream* state)
{
	// called when we load a preset, the model has to be reloaded
	IBStreamer streamer (state, kLittleEndian);
	
	return kResultOk;
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_PROCESSOR_CLASS_NAME::getState (IBStream* state)
{
	// here we need to save the model
	IBStreamer streamer (state, kLittleEndian);

	return kResultOk;
}

SG_PLUGIN_NAMESPACE_CLOSE
