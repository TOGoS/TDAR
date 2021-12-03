#pragma once
#ifndef SIMPLEINSTRUMENTSTATE_H
#define SIMPLEINSTRUMENTSTATE_H

#include "Jukebox.h"

/**
 * @brief	This is the main class for the rack extension. 
 * @details	It holds all state and has the RenderBatch function which is the starting point for rendering. This class is 
 *			created by CreateNativeObject in JukeboxExports.cpp
 **/
class SGP20R
{
protected:
	TJBox_PropertyRef frequencyPropertyRef;
	TJBox_ObjectRef noteCvRef;
	TJBox_PropertyRef noteCvValueRef;
	TJBox_PropertyRef noteCvConnectedRef;
	TJBox_ObjectRef gateCvRef;
	TJBox_PropertyRef gateCvValueRef;

#ifdef DEBUG
	float previousNoteCvValue = -1;
	float previousGateCvValue = -1;
	bool previousNoteCvConnected = false;
#endif

	float phase = 0;
public:
	SGP20R();
	// No destructor since this class is allocated by JBox_Export_CreateNativeObject,
	//	which means that the destructor would never be called anyway (though any memory we allocated will be automatically deallocated)
	//	public: ~CP0015C();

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
