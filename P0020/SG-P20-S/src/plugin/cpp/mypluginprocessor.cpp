//------------------------------------------------------------------------
// Copyright(c) 2021 SynthGen, LLC.
//------------------------------------------------------------------------

#include "mypluginprocessor.h"
#include "myplugincids.h"
#include "mypluginparamids.h"
#include "version.h"

#include "base/source/fstreamer.h"
#include "pluginterfaces/vst/ivstparameterchanges.h"

#include "public.sdk/source/vst/vstaudioprocessoralgo.h"

#include <sg2100/util/ssprintf.hpp>

using namespace Steinberg;

SG_PLUGIN_NAMESPACE_OPEN

// #include <cmath> is unreliable at defining this, so...
static const double pi = 3.14159265358979323846;

//------------------------------------------------------------------------
// SG_PLUGIN_PROCESSOR_CLASS_NAME
//------------------------------------------------------------------------
SG_PLUGIN_PROCESSOR_CLASS_NAME::SG_PLUGIN_PROCESSOR_CLASS_NAME ()
{
	//--- set the wanted controller for our processor
	setControllerClass (controllerUid);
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

template <typename SampleType>
void generateAudio(SampleType** out, int32 channelCount, int32 sampleCount, float gain, float phase0, float frequency, float sampleRate) {
	for( int32 i=0; i<channelCount; ++i ) {
		SampleType *channelSamples = out[i];
		for( int32 k=0; k < sampleCount; ++k ) {
			float phase = phase0 + (k * frequency) / sampleRate;
			(*channelSamples++) = gain * std::sin(phase * SG_PLUGIN_NAMESPACE::pi * 2);
		}
	}
}

using Sample32 = float;//Steinberg::Vst::Sample32;
using Sample64 = double;//Steinberg::Vst::Sample64;

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_PROCESSOR_CLASS_NAME::process( Vst::ProcessData& data )
{
	if( data.numOutputs < 1 ) {
		// *shrug*
		return kResultOk;
	}
	
	Vst::IParameterChanges *paramChanges = data.inputParameterChanges;
	if( paramChanges ) {
		int32 numParamsChanged = paramChanges->getParameterCount ();
		// for each parameter which are some changes in this audio block:
		for( int32 i = 0; i < numParamsChanged; i++ ) {
			Vst::IParamValueQueue *paramQueue = paramChanges->getParameterData (i);
			if( paramQueue ) {
				Vst::ParamValue value;
				int32 sampleOffset;
				int32 numPoints = paramQueue->getPointCount ();
				switch( paramQueue->getParameterId() ) {
					case PARAM_GAIN:
						// TODO: Don't just use the last one
						if( paramQueue->getPoint(numPoints - 1, sampleOffset, value) == kResultTrue ) {
							this->gain = (float)value;
						}
						break;
					case PARAM_FREQUENCY:
						// TODO: Don't just use the last one
						if( paramQueue->getPoint(numPoints - 1, sampleOffset, value) == kResultTrue ) {
							this->frequency = 440 * powf(2.0f, (value - 0.5) * 8);
						}
						break;
				}
			}
		}
	}
	
	int32 numChannels = data.outputs[0].numChannels;
	void **out = getChannelBuffersPointer (processSetup, data.outputs[0]);
	

	switch( data.symbolicSampleSize ) {
	case Steinberg::Vst::kSample32:
		generateAudio<Sample32>((Sample32**)out, numChannels, data.numSamples, gain, this->phase, this->frequency, this->processSetup.sampleRate);
		break;
	case Steinberg::Vst::kSample64:
		generateAudio<Sample64>((Sample64**)out, numChannels, data.numSamples, gain, this->phase, this->frequency, this->processSetup.sampleRate);
		break;
	default:
		throw std::runtime_error(sg2100::util::ssprintf("Unsupported sample size: %d", data.symbolicSampleSize));
	}
	const int maxPeriods = 2 * 2 * 3 * 3; // 44100 is nice but maybe too high for float32 phase tracking
	this->phase = flooredDivisionModulo(this->phase + this->frequency * data.numSamples / this->processSetup.sampleRate, maxPeriods);
	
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
