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

using namespace Steinberg;

namespace sg2100 { namespace p0008c {
//------------------------------------------------------------------------
// P0008CProcessor
//------------------------------------------------------------------------
P0008CProcessor::P0008CProcessor ()
{
	//--- set the wanted controller for our processor
	setControllerClass (kP0008CControllerUID);
}

//------------------------------------------------------------------------
P0008CProcessor::~P0008CProcessor ()
{}

//------------------------------------------------------------------------
tresult PLUGIN_API P0008CProcessor::initialize (FUnknown* context)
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
tresult PLUGIN_API P0008CProcessor::terminate ()
{
	// Here the Plug-in will be de-instanciated, last possibility to remove some memory!
	
	//---do not forget to call parent ------
	return AudioEffect::terminate ();
}

//------------------------------------------------------------------------
tresult PLUGIN_API P0008CProcessor::setActive (TBool state)
{
	//--- called when the Plug-in is enable/disable (On/Off) -----
	return AudioEffect::setActive (state);
}

#include "jsf.h"

jsf32na jsfRand(0xcafe5ee1);

template <typename SampleType>
void generateAudio(SampleType **in, SampleType** out, int32 channelCount, int32 sampleCount, float phase, float phaseDeltaPerSample) {
	for( int32 i=0; i<channelCount; ++i ) {
		float channelPhase = phase;
		SampleType *inSamps  =  in[i];
		SampleType *outSamps = out[i];
		for( int32 k=sampleCount; k >= 0; --k ) {
			float modulatorValue = /* jack figure this out */ channelPhase * 2 - 1;
			//(*channelSamples++) = gain * (((int32)(jsfRand()) & 0xFFFF) / 32767.5f - 1.0f);
			(*outSamps++) = (*inSamps++) > modulatorValue ? -1 : 1;
			channelPhase += phaseDeltaPerSample;

			// TODO: fdmod
			while( channelPhase > 1 ) channelPhase -= 1;
		}
	}
}

using Sample32 = float;//Steinberg::Vst::Sample32;
using Sample64 = double;//Steinberg::Vst::Sample64;

//------------------------------------------------------------------------
tresult PLUGIN_API P0008CProcessor::process( Vst::ProcessData& data )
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
					case PARAM_FREQUENCY:
						// TODO: Don't just use the last one
						if( paramQueue->getPoint(numPoints - 1, sampleOffset, value) == kResultTrue ) {
							this->frequency = (float)value;
						}
						break;
				}
			}
		}
	}
	
	int32 numChannels = data.outputs[0].numChannels;
	void **out = getChannelBuffersPointer (processSetup, data.outputs[0]);
   void **in = getChannelBuffersPointer (processSetup, data.inputs[0]);

   float phase = this->phase;

	// FIXME 
	float phaseDeltaPerSample = 440.0 / 44100.0;
	
	if( data.symbolicSampleSize == Steinberg::Vst::kSample32 ) {
		generateAudio<Sample32>( (Sample32**)in, (Sample32**)out, numChannels, data.numSamples, phase, phaseDeltaPerSample );
	} else {
		generateAudio<Sample64>( (Sample64**)in, (Sample64**)out, numChannels, data.numSamples, phase, phaseDeltaPerSample );
	}

	this->phase += phaseDeltaPerSample * data.numSamples;
	while (this->phase > 1) this->phase -= 1;
	
	return kResultOk;
}

//------------------------------------------------------------------------
tresult PLUGIN_API P0008CProcessor::setupProcessing (Vst::ProcessSetup& newSetup)
{
	//--- called before any processing ----
	return AudioEffect::setupProcessing (newSetup);
}

//------------------------------------------------------------------------
tresult PLUGIN_API P0008CProcessor::canProcessSampleSize (int32 symbolicSampleSize)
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
tresult PLUGIN_API P0008CProcessor::setState (IBStream* state)
{
	// called when we load a preset, the model has to be reloaded
	IBStreamer streamer (state, kLittleEndian);
	
	return kResultOk;
}

//------------------------------------------------------------------------
tresult PLUGIN_API P0008CProcessor::getState (IBStream* state)
{
	// here we need to save the model
	IBStreamer streamer (state, kLittleEndian);

	return kResultOk;
}

//------------------------------------------------------------------------
}} // namespace sg2100::p0008c
