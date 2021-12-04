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

inline float flooredDivisionModulo(float dividend, float divisor) {
	return dividend - divisor * std::floor(dividend / divisor);
}

static const float THE_WAVE_TABLE[4] = {
	0, 1, 0, -1 // TODO: Sine instead of triangle
};
static const float THE_WAVE_TABLE_SLOPES[4] = {
	1, -1, -1, 1 // TODO: Sine instead of triangle
};
float interpolate( const float *samples, const float *slopes, const size_t sampleCount, float phase ) {
	phase = phase - std::floor(phase);
	JBOX_ASSERT(phase >= 0);
	JBOX_ASSERT(phase < 1);
	float scaledPhase = phase * sampleCount;
	JBOX_ASSERT(scaledPhase >= 0); // by definition lmao
	JBOX_ASSERT(scaledPhase < sampleCount); // by definition lmao
	size_t index = std::floor(scaledPhase);
	JBOX_ASSERT(index >= 0); // by definition lmao
	JBOX_ASSERT(index < sampleCount);
	float ratio = scaledPhase - index;
	return samples[index] + ratio * slopes[index];
}

void SGP20R::renderBatch(const TJBox_PropertyDiff iPropertyDiffs[], TJBox_UInt32 iDiffCount) {
#ifdef DEBUG
	JBOX_TRACEVALUES("SGP20R::renderBatch", nullptr, 0);
#endif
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
	// Something something, add 0.1 when decoding?
	// Maybe put a switch on the back for legacy device compatibility.
	float cvNote = noteCvConnected ? clamp(noteCvValue * 127, 0, 127) : referenceNoteNumber;

	float frequency = referencePitch * decodeFrequencyMultiplier(frequencyKnobValue) * noteToFrequencyMultiplier(cvNote, referenceNoteNumber) * masterTuneMultiplier;
	//float frequency = referencePitch * decodeFrequencyMultiplier(frequencyKnobValue) * masterTuneMultiplier;

	// Create our own temporary sample buffers. NOTE - if we want to use JBox_FFT functions, we must not allocate
	// buffers on stack. See the SilenceDetectionDemo for more information.
	TJBox_AudioSample leftBuffer[kBatchSize];
	TJBox_AudioSample rightBuffer[kBatchSize];
	
	const int maxPeriods = 2 * 2 * 3 * 3; // 44100 is nice but maybe too high for float32 phase tracking
	for( int i=0; i<kBatchSize; ++i ) {
		leftBuffer[i] = rightBuffer[i] = sin(phase * 2 * kPi);
		/*
			interpolate(
				THE_WAVE_TABLE, THE_WAVE_TABLE_SLOPES, 4,
				this->phase
			);
		*/
		this->phase += frequency / sampleRate;
		phase = flooredDivisionModulo(phase, maxPeriods);
		JBOX_ASSERT(phase >= 0);
		JBOX_ASSERT(phase < maxPeriods);
	}
	
	TJBox_ObjectRef audioOutLeftObjectRef = JBox_GetMotherboardObjectRef("/audio_outputs/left");
	TJBox_ObjectRef audioOutRightObjectRef = JBox_GetMotherboardObjectRef("/audio_outputs/right");

	TJBox_Value leftAudioOutValue = JBox_LoadMOMPropertyByTag(audioOutLeftObjectRef, kJBox_AudioOutputBuffer);
	JBox_SetDSPBufferData(leftAudioOutValue, 0, kBatchSize, leftBuffer);
	TJBox_Value rightAudioOutValue = JBox_LoadMOMPropertyByTag(audioOutRightObjectRef, kJBox_AudioOutputBuffer);
	JBox_SetDSPBufferData(rightAudioOutValue, 0, kBatchSize, rightBuffer);
}
