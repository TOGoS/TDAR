//------------------------------------------------------------------------
// Copyright(c) 2021 SynthGen, LLC.
//------------------------------------------------------------------------

#include "mypluginprocessor.h"
#include "myplugincids.h"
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
	addEventInput (STR16 ("Event In"), 1);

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
void generateAudio(SampleType** out, int32 channelCount, int32 sampleCount) {
	for( int32 i=0; i<channelCount; ++i ) {
		SampleType *channelSamples = out[i];
		for( int32 k=sampleCount; k >= 0; --k ) {
			(*channelSamples++) = ((int32)(jsfRand()) & 0xFFFF) / 32767.5f - 1.0f;
		}
	}
}

using Sample32 = float;//Steinberg::Vst::Sample32;
using Sample64 = double;//Steinberg::Vst::Sample64;

//------------------------------------------------------------------------
tresult PLUGIN_API P0008CProcessor::process (Vst::ProcessData& data)
{
	//--- First : Read inputs parameter changes-----------

    /*if (data.inputParameterChanges)
    {
        int32 numParamsChanged = data.inputParameterChanges->getParameterCount ();
        for (int32 index = 0; index < numParamsChanged; index++)
        {
            if (auto* paramQueue = data.inputParameterChanges->getParameterData (index))
            {
                Vst::ParamValue value;
                int32 sampleOffset;
                int32 numPoints = paramQueue->getPointCount ();
                switch (paramQueue->getParameterId ())
                {
				}
			}
		}
	}*/
	
	//--- Here you have to implement your processing

	if( data.numOutputs < 1 ) {
		// *shrug*
		return kResultOk;
	}
	
	int32 numChannels = data.outputs[0].numChannels;
	void **out = getChannelBuffersPointer (processSetup, data.outputs[0]);
	
	if( data.symbolicSampleSize == Steinberg::Vst::kSample32 ) {
		generateAudio<Sample32>( (Sample32**)out, numChannels, data.numSamples );
	} else {
		generateAudio<Sample64>( (Sample64**)out, numChannels, data.numSamples );
	}
	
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
