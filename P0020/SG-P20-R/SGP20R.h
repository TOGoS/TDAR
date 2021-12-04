#pragma once
#ifndef SIMPLEINSTRUMENTSTATE_H
#define SIMPLEINSTRUMENTSTATE_H

#include "Jukebox.h"
#include <limits>

class ResetRequestTracker {
	TJBox_ObjectRef transportRef = JBox_GetMotherboardObjectRef("/transport");
	TJBox_Int16 resetRequestCount = 0;

public:
	ResetRequestTracker() {
		JBOX_TRACE("ResetRequestTracker::ResetRequestTracker()");
	}

	bool checkForResetRequest() {
		TJBox_Int16 newRrc = JBox_LoadMOMPropertyAsNumber(this->transportRef, kJBox_TransportRequestResetAudio);
		if (newRrc != 0.f && this->resetRequestCount != newRrc) {
			TJBox_Value debugValues[] = {
				JBox_MakeNumber(this->resetRequestCount),
				JBox_MakeNumber(newRrc)
			};
			JBOX_TRACEVALUES("Reset requested; old/new reset counts: ^0, ^1", debugValues, 2);
			this->resetRequestCount = newRrc;
			return true;
		} else {
			return false;
		}
	}
};

/**
 * @brief	This is the main class for the rack extension. 
 * @details	It holds all state and has the RenderBatch function which is the starting point for rendering. This class is 
 *			created by CreateNativeObject in JukeboxExports.cpp
 **/
class SGP20R
{
protected:
	ResetRequestTracker resetRequestTracker;
	TJBox_PropertyRef frequencyPropertyRef;
	TJBox_PropertyRef noteCvValueRef;
	TJBox_PropertyRef noteCvConnectedRef;
	TJBox_PropertyRef gateCvValueRef;
	TJBox_PropertyRef gateCvConnectedRef;

#ifdef DEBUG
	float previousNoteCvValue = -1;
	float previousGateCvValue = -1;
	bool previousNoteCvConnected = false;
#endif

	const float minGain = 1.0/65536.0;
	const float maxFrequencyChangePerSecond = 64; // i.e. 6 octaves

	float frequency;
	float gain;
	float phase;
public:
	SGP20R();
	// No destructor since this class is allocated by JBox_Export_CreateNativeObject,
	//	which means that the destructor would never be called anyway (though any memory we allocated will be automatically deallocated)
	//	public: ~CP0015C();

	void reset();

	/**
	 * @brief	Main starting point for rendering audio
	 * @details	One of the first thing you'll stumble upon as a rack extension developer is if properties should be 
	 *			fetched using "diffs" or by use of Jukebox SDK functions such as JBox_LoadMOMProperty. You have both 
	 *			options and they have their pros and cons. In this example most properties are fetched using 
	 *			JBox_LoadMOMProperty, but note diffs are fetched through iPropertyDiffs. In order to get these diffs 
	 *			you have to set them up in realtime_controller.lua/rt_input_setup/notify .
	 **/
	void renderBatch(const TJBox_PropertyDiff iPropertyDiffs[], TJBox_UInt32 iDiffCount);
};

#endif
