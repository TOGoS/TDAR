#include <cmath>
#include "SGP20R.h"
#include "Jukebox.h"
#include "Constants.h"

SGP20R::SGP20R()
{
}

void SGP20R::renderBatch(const TJBox_PropertyDiff iPropertyDiffs[], TJBox_UInt32 iDiffCount) {
	TJBox_ObjectRef environmentRef = JBox_GetMotherboardObjectRef("/environment");
	TJBox_Float64 sampleRate = JBox_LoadMOMPropertyAsNumber(environmentRef, kJBox_EnvironmentSystemSampleRate); // e.g. 44100
	TJBox_Float64 frequency = 440; // TODO: Load from a knob
	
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
