//------------------------------------------------------------------------
// Copyright(c) 2021 SynthGen, LLC.
//------------------------------------------------------------------------

#pragma once

#include "version.h"
#include "LinearParameterValueCodec.hpp"
#include "public.sdk/source/vst/vstaudioeffect.h"
#include <sg2100/util/paramutil.hpp>

SG_PLUGIN_NAMESPACE_OPEN

//------------------------------------------------------------------------
//  SG_PLUGIN_PROCESSOR_CLASS_NAME
//------------------------------------------------------------------------
class SG_PLUGIN_PROCESSOR_CLASS_NAME : public Steinberg::Vst::AudioEffect
{
public:
	SG_PLUGIN_PROCESSOR_CLASS_NAME ();
	~SG_PLUGIN_PROCESSOR_CLASS_NAME () SMTG_OVERRIDE;

	sg2100::util::SlewLimiter gainLimiter;
	sg2100::util::SlewLimiter octaveLimiter;

	std::vector<float> gainBuffer;
	std::vector<float> freqBuffer;
	std::vector<float> phaseBuffer;

	float targetGainDb = 1.0f;
	float targetOctave = 0.0f;

	float phase = 0.0f;

    // Create function
	static Steinberg::FUnknown* createInstance (void* /*context*/) 
	{ 
		return (Steinberg::Vst::IAudioProcessor*)new SG_PLUGIN_PROCESSOR_CLASS_NAME;
	}

	//--- ---------------------------------------------------------------------
	// AudioEffect overrides:
	//--- ---------------------------------------------------------------------
	/** Called at first after constructor */
	Steinberg::tresult PLUGIN_API initialize (Steinberg::FUnknown* context) SMTG_OVERRIDE;
	
	/** Called at the end before destructor */
	Steinberg::tresult PLUGIN_API terminate () SMTG_OVERRIDE;
	
	/** Switch the Plug-in on/off */
	Steinberg::tresult PLUGIN_API setActive (Steinberg::TBool state) SMTG_OVERRIDE;

	/** Will be called before any process call */
	Steinberg::tresult PLUGIN_API setupProcessing (Steinberg::Vst::ProcessSetup& newSetup) SMTG_OVERRIDE;
	
	/** Asks if a given sample size is supported see SymbolicSampleSizes. */
	Steinberg::tresult PLUGIN_API canProcessSampleSize (Steinberg::int32 symbolicSampleSize) SMTG_OVERRIDE;

	/** Here we go...the process call */
	Steinberg::tresult PLUGIN_API process (Steinberg::Vst::ProcessData& data) SMTG_OVERRIDE;
		
	/** For persistence */
	Steinberg::tresult PLUGIN_API setState (Steinberg::IBStream* state) SMTG_OVERRIDE;
	Steinberg::tresult PLUGIN_API getState (Steinberg::IBStream* state) SMTG_OVERRIDE;
};

SG_PLUGIN_NAMESPACE_CLOSE
