#include <cmath>
#include "SGP20R.h"
#include "Jukebox.h"
#include "Constants.h"

static float clamp(float value, float min, float max) {
	return value < min ? min : value > max ? max : value;
}

// Frequency multiplier relative to
static float noteToFrequencyMultiplier(float noteNumber, int zeroNote)
{
	return std::pow(2.0f, (noteNumber - zeroNote) / 12.0f);
}


SGP20R::SGP20R()
{
	TJBox_ObjectRef props = JBox_GetMotherboardObjectRef("/custom_properties");
	this->frequencyPropertyRef = JBox_MakePropertyRef(props, "frequency");
	this->noteCvRef = JBox_GetMotherboardObjectRef("/cv_inputs/note_cv");
	this->gateCvRef = JBox_GetMotherboardObjectRef("/cv_inputs/gate_cv");
	this->noteCvValueRef = JBox_MakePropertyRef(this->noteCvRef, "value");
	this->noteCvConnectedRef = JBox_MakePropertyRef(this->noteCvRef, "connected");
	this->gateCvValueRef = JBox_MakePropertyRef(this->noteCvRef, "value");
}

float decodeFrequencyMultiplier(float dataValue) {
	float vOct = 8 * (dataValue - 0.5);
	return powf(2, vOct);
}

void SGP20R::renderBatch(const TJBox_PropertyDiff iPropertyDiffs[], TJBox_UInt32 iDiffCount) {
	TJBox_ObjectRef environmentRef = JBox_GetMotherboardObjectRef("/environment");
	TJBox_Float64 sampleRate = JBox_LoadMOMPropertyAsNumber(environmentRef, kJBox_EnvironmentSystemSampleRate); // e.g. 44100
	TJBox_Float64 masterTuneCents = JBox_LoadMOMPropertyAsNumber(environmentRef, kJBox_EnvironmentMasterTune);
	TJBox_Float64 frequencyKnobValue = JBox_GetNumber(JBox_LoadMOMProperty(this->frequencyPropertyRef));
	TJBox_Value noteCvRawValue = JBox_LoadMOMProperty(this->noteCvValueRef);
	TJBox_Value gateCvRawValue = JBox_LoadMOMProperty(this->gateCvValueRef);
	TJBox_Value noteCvRawConnected = JBox_LoadMOMProperty(this->noteCvConnectedRef);
	TJBox_Float64 noteCvValue = JBox_GetNumber(noteCvRawValue);
	TJBox_Float64 gateCvValue = JBox_GetNumber(gateCvRawValue);
	bool noteCvConnected = JBox_GetBoolean(noteCvRawConnected);
	
#if DEBUG
	if(
		noteCvValue != this->previousNoteCvValue ||
		gateCvValue != this->previousGateCvValue ||
		noteCvConnected != this->previousNoteCvConnected
	) {
		TJBox_Value values[] = {noteCvRawValue, gateCvRawValue, noteCvRawConnected};
		JBOX_TRACEVALUES("Raw CV values: note:^0, gate:^1, connected:^2", values, 3);
		this->previousNoteCvValue = noteCvValue;
		this->previousGateCvValue = gateCvValue;
		this->previousNoteCvConnected = noteCvConnected;
	}
#endif

	// This can be any note.  C4 is what VCV Rack uses for 0V.
	float referenceNoteNumber = C4_NOTE_NUMBER;
	float referencePitch = C4_PITCH;

	float masterTuneMultiplier = powf(2, masterTuneCents / 1200);
	float cvNote = noteCvConnected ? clamp(noteCvValue * 127 + 0.1, 0, 127) : referencePitch;

	float frequency = referencePitch * decodeFrequencyMultiplier(frequencyKnobValue) * noteToFrequencyMultiplier(cvNote, referenceNoteNumber) * masterTuneMultiplier;

	// Create our own temporary sample buffers. NOTE - if we want to use JBox_FFT functions, we must not allocate
	// buffers on stack. See the SilenceDetectionDemo for more information.
	TJBox_AudioSample leftBuffer[kBatchSize];
	TJBox_AudioSample rightBuffer[kBatchSize];
	
	const int maxPeriods = 2 * 2 * 3 * 3; // 44100 is nice but maybe too high for float32 phase tracking
	for( int i=0; i<kBatchSize; ++i ) {
		leftBuffer[i] = rightBuffer[i] = sin(this->phase * kPi * 2);
		this->phase += frequency / sampleRate;
		//if( phase >= 44100 ) phase -= 44100; // coincidentally...
		if( phase >= maxPeriods ) phase -= maxPeriods;
	}
	
	TJBox_ObjectRef audioOutLeftObjectRef = JBox_GetMotherboardObjectRef("/audio_outputs/left");
	TJBox_ObjectRef audioOutRightObjectRef = JBox_GetMotherboardObjectRef("/audio_outputs/right");

	TJBox_Value leftAudioOutValue = JBox_LoadMOMPropertyByTag(audioOutLeftObjectRef, kJBox_AudioOutputBuffer);
	JBox_SetDSPBufferData(leftAudioOutValue, 0, kBatchSize, leftBuffer);
	TJBox_Value rightAudioOutValue = JBox_LoadMOMPropertyByTag(audioOutRightObjectRef, kJBox_AudioOutputBuffer);
	JBox_SetDSPBufferData(rightAudioOutValue, 0, kBatchSize, rightBuffer);
}
