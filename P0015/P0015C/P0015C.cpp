#include <cmath>
#include "heck/heck.hpp"
#include "P0015C.h"
#include "SampleSound.h"
#include "VoicePool.h"

/**
 * @brief clamp is documented in the SDK and is just a constrained float -> int conversion
 **/
static TJBox_Tag clamp(TJBox_Float64 value, int lower, int upper) 
{
	return static_cast<TJBox_Tag>(value < lower ? lower : (value > upper ? upper : value)); 
}

CP0015C::CP0015C()
	: heckRand(1234)
	, fVolumeGain(0.f)
	, fNoiseGain(0.f)
	, fLastVolumeGain(0.f)
	, fLastGateCV(0)
	, fLastNoteCV(64)
	, fSecondsBeforeNoteOnTurnOff(-1.f)
{
	// Obtain references to the properties we want to use.		
	//fAudioOutLeftObjectRef = JBox_GetMotherboardObjectRef("/audio_outputs/left");
	//fAudioOutRightObjectRef = JBox_GetMotherboardObjectRef("/audio_outputs/right");
	TJBox_ObjectRef noteCVRef = JBox_GetMotherboardObjectRef("/cv_inputs/note_cv");
	fNoteCVInputRef = JBox_MakePropertyRef(noteCVRef, "value"); //To use CV trim knobs, use "trimmed_value"
	TJBox_ObjectRef gateCVRef = JBox_GetMotherboardObjectRef("/cv_inputs/gate_cv");
	fGateCVInputRef = JBox_MakePropertyRef(gateCVRef, "value");
	fGateConnectedCVInputRef = JBox_MakePropertyRef(gateCVRef, "connected");

	TJBox_ObjectRef props = JBox_GetMotherboardObjectRef("/custom_properties");
	fVolumePropertyRef = JBox_MakePropertyRef(props, "volume");
	fNoiseGainPropertyRef = JBox_MakePropertyRef(props, "noise_gain");
	fFrequencyPropertyRef = JBox_MakePropertyRef(props, "frequency");
	fWaveformRef = JBox_MakePropertyRef(props, "waveform");
	fNoteOnPropertyRef = JBox_MakePropertyRef(props, "noteon");
	fPitchBendPropertyRef = JBox_MakePropertyRef(props, "pitchBend");
	fModWheelPropertyRef = JBox_MakePropertyRef(props, "modWheel");	
	fSamplePlayRef = JBox_MakePropertyRef(props, "sampleplay");
	//fSampleSoundNativeObjectRef = JBox_MakePropertyRef(props, "sample_sound_native_object");

	//fEnvironmentRef = JBox_GetMotherboardObjectRef("/environment");
	//fTransportRef = JBox_GetMotherboardObjectRef("/transport");
	//fNoteStates = JBox_GetMotherboardObjectRef("/note_states");
}

void CP0015C::HandleNoteOnNoteOffDiffs(const TJBox_PropertyDiff iPropertyDiffs[], TJBox_UInt32 iDiffCount)
{
	TJBox_ObjectRef fNoteStates = JBox_GetMotherboardObjectRef("/note_states");

	for (TJBox_UInt32 i = 0; i < iDiffCount; ++i) {

		// Check "normal" note messages (i.e. from MIDI controller or sequencer)
		if (iPropertyDiffs[i].fPropertyRef.fObject == fNoteStates){

			TJBox_Tag noteIndex = iPropertyDiffs[i].fPropertyTag;
			JBOX_ASSERT(noteIndex != static_cast<TJBox_Tag>(-1));

			// Currently we only use one batch's precision. If you want to have timing precision within a batch
			// you can read property diff data here.

			TJBox_Float64 velocity = JBox_GetNumber(iPropertyDiffs[i].fCurrentValue);

			if (velocity > 0.0f) {
				bool playSample = JBox_GetBoolean(JBox_LoadMOMProperty(fSamplePlayRef)) ? true : false;
				//fVoicePool.NoteOn(noteIndex, velocity, fFrequencyShift, fWaveForm, false, playSample);
				FlashNoteOnLamp();
			}
			else {
				//fVoicePool.NoteOff(noteIndex);
			}
		}
	}			
}

void CP0015C::HandleVolumeChangesAndSetVolume()
{
	// Volume [0..1]
	TJBox_Float32 vol = static_cast<TJBox_Float32>(JBox_GetNumber(JBox_LoadMOMProperty(fVolumePropertyRef)));

	const float correctedVolume = vol/0.7f;
	float targetGain = correctedVolume * correctedVolume * correctedVolume;

	// Filter changes to avoid nasty sounds.
	if (std::abs(fLastVolumeGain - targetGain) < 0.01f) {
		fVolumeGain = targetGain;
	}
	else {
		fVolumeGain += (targetGain - fLastVolumeGain) / 100.0f;
	}
	fLastVolumeGain = fVolumeGain;

  TJBox_Float32 noiseGainDataValue = static_cast<TJBox_Float32>(JBox_GetNumber(JBox_LoadMOMProperty(fNoiseGainPropertyRef)));
  this->fNoiseGain = std::pow(noiseGainDataValue / 0.8f, 4.0f);
}


void CP0015C::HandleCVInputChanges()
{
	// You always have to think about how CV changes make sense in your case. CV is monophonic. For the SimpleInstrument
	// we don't react to non-zero gate changes (e.g. from 120 to 100), but  detect gate changes from zero and use that as NoteOn/NoteOff. 
	// But only for CV triggered voices, and thus we store if the voices are CV trigged or not. This is a bit special
	// as we thus differ between "CV notes" and "MIDI notes" and don't let them interfere. The other Reason devices don't work 
	// like that. Anyhow - note that sequencer notes and live played notes will still interfere.
	
	// First - check if gate is connected, if not - don't do anything
	if (!JBox_GetBoolean(JBox_LoadMOMProperty(fGateConnectedCVInputRef))) {
		return;
	}

	TJBox_Value noteCVValue = JBox_LoadMOMProperty(fNoteCVInputRef);
	TJBox_Value gateCVValue = JBox_LoadMOMProperty(fGateCVInputRef);
	TJBox_Tag noteCV = clamp(JBox_GetNumber(noteCVValue) * 127.f + 0.1f, 0, 127);
	TJBox_Tag gateCV = clamp(JBox_GetNumber(gateCVValue) * 127.f, 0, 127);

	if (gateCV != fLastGateCV || noteCV != fLastNoteCV) {

#if DEBUG
		TJBox_Value values[] = {noteCVValue, gateCVValue};
		JBOX_TRACEVALUES("Note CV ^0 Gate CV ^1 ", values, 2);
#endif // DEBUG

		if (gateCV != 0 && fLastGateCV != 0) {
			//Legato
			if (noteCV != fLastNoteCV) {
				//fVoicePool.ChangeCVLegato(noteCV, fFrequencyShift);
			}
		}
		else {
			bool playSample = JBox_GetBoolean(JBox_LoadMOMProperty(fSamplePlayRef)) ? true : false;
			//fVoicePool.CVNoteOnOff(noteCV, gateCV, fFrequencyShift, fWaveForm, playSample);
			if (gateCV > 0) {
				FlashNoteOnLamp();
			}
		}

		fLastGateCV = gateCV;
		fLastNoteCV = noteCV;
	}
}

void CP0015C::FlashNoteOnLamp()
{
	// We set the "Note on" property (shown by a lamp) to flash if there are active voices
	// Note that we don't have to write to GUI displays very often
	
	JBox_StoreMOMProperty(fNoteOnPropertyRef, JBox_MakeBoolean(true));
	fSecondsBeforeNoteOnTurnOff = 0.3f;
}

void CP0015C::HandleNoteOnLampTurnOff()
{
	if (fSecondsBeforeNoteOnTurnOff > 0.f) {
		fSecondsBeforeNoteOnTurnOff -= kBatchSize / fSampleRate;
	}
	else if (fSecondsBeforeNoteOnTurnOff > -1.f) {
		JBox_StoreMOMProperty(fNoteOnPropertyRef, JBox_MakeBoolean(false));
		fSecondsBeforeNoteOnTurnOff = -1.f;
	}
}

void CP0015C::ResetIfRequested()
{
	TJBox_ObjectRef fTransportRef = JBox_GetMotherboardObjectRef("/transport");
	TJBox_Float64 requestResetCounter = JBox_LoadMOMPropertyAsNumber(fTransportRef, kJBox_TransportRequestResetAudio);
	if (requestResetCounter != 0.f && fLastRequestResetCounter != requestResetCounter) {
		//fVoicePool.Reset();
		fLastRequestResetCounter = requestResetCounter;

		JBOX_TRACE("Reset audio");
	}
}

void CP0015C::RenderBatch(const TJBox_PropertyDiff iPropertyDiffs[], TJBox_UInt32 iDiffCount)
{
	ResetIfRequested();

	TJBox_ObjectRef fEnvironmentRef = JBox_GetMotherboardObjectRef("/environment");

	// Fetch properties used by many functions and store for usage. Note that they're only valid throughout this RenderBatch call
	// Another option would be two have one class without transitive state using another class that reads these properties
	fFrequencyShift = JBox_GetNumber(JBox_LoadMOMProperty(fFrequencyPropertyRef)) * 19.0;
	fWaveForm = static_cast<EWaveFormType>(static_cast<int>(JBox_GetNumber(JBox_LoadMOMProperty(fWaveformRef))));
	fSampleRate = JBox_LoadMOMPropertyAsNumber(fEnvironmentRef, kJBox_EnvironmentSystemSampleRate); // e.g. 44100

	// MIDI
	HandleNoteOnNoteOffDiffs(iPropertyDiffs, iDiffCount);

	// CV
	HandleCVInputChanges();

	HandleVolumeChangesAndSetVolume();

	HandleNoteOnLampTurnOff();

	// Don't do anything if nothing is playing
	/*
	if (fVoicePool.GetActiveVoiceCount() == 0) {
		return;
	}
	*/

	// Fetch interesting properties from host before rendering
	// Note that we always have at least two ways of getting these values: either we subscribe to changes in 
	// realtime_controller.lua and save them in a native object (faster render but possible latency), or we 
	// fetch them as we do here - in RenderBatch (more function calls in render but no latency)
	TJBox_Float64 masterTune = JBox_LoadMOMPropertyAsNumber(fEnvironmentRef, kJBox_EnvironmentMasterTune); // [-100..100]
	TJBox_Float64 pitchBend = JBox_GetNumber(JBox_LoadMOMProperty(fPitchBendPropertyRef));
	TJBox_Float64 modWheel = JBox_GetNumber( JBox_LoadMOMProperty(fModWheelPropertyRef));

	// Create our own temporary sample buffers. NOTE - if we want to use JBox_FFT functions, we must not allocate
	// buffers on stack. See the SilenceDetectionDemo for more information.
	TJBox_AudioSample leftBuffer[kBatchSize];
	TJBox_AudioSample rightBuffer[kBatchSize];

	// We get our sample sound object. Note that this object is only guaranteed to live throughout this function 
	// call as we create new objects when we change sample rates. Thus we can't store CSampleSound pointers on our
	// CVoice objects but have to pass it as a parameter in the render phase.
	//const CSampleSound* sampleSound = static_cast<const CSampleSound*>(
	//	JBox_GetNativeObjectRO(JBox_LoadMOMProperty(fSampleSoundNativeObjectRef)));

	// sampleSound can be NULL

	// Let voice pool render all active voices/sounds
	//fVoicePool.RenderVoices(leftBuffer, rightBuffer, fSampleRate, pitchBend, modWheel, masterTune, sampleSound);

	// Since no voice pool, need to zero everything!
	// Otherwise nonsensical data and assertion errors.
	for( size_t i=0; i<kBatchSize; ++i ) leftBuffer[i] = rightBuffer[i] = 0;

	heck::addRandom(this->fNoiseGain, leftBuffer, kBatchSize, heckRand);
	heck::addRandom(this->fNoiseGain, rightBuffer, kBatchSize, heckRand);

	// Multiply audio buffers by our volume property value
	for (size_t i = 0; i < kBatchSize; i++) {
		leftBuffer[i] *= fVolumeGain;
		rightBuffer[i] *= fVolumeGain;
	}

	TJBox_ObjectRef fAudioOutLeftObjectRef = JBox_GetMotherboardObjectRef("/audio_outputs/left");
	TJBox_ObjectRef fAudioOutRightObjectRef = JBox_GetMotherboardObjectRef("/audio_outputs/right");

	// Write modified audio buffers to outputs (but only if there is sound as we've already returned if no active voices)
	TJBox_Value leftAudioOutValue = JBox_LoadMOMPropertyByTag(fAudioOutLeftObjectRef, kJBox_AudioOutputBuffer);
	JBox_SetDSPBufferData(leftAudioOutValue, 0, kBatchSize, leftBuffer);
	TJBox_Value rightAudioOutValue = JBox_LoadMOMPropertyByTag(fAudioOutRightObjectRef, kJBox_AudioOutputBuffer);
	JBox_SetDSPBufferData(rightAudioOutValue, 0, kBatchSize, rightBuffer);
}
