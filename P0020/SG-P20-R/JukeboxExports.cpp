#include "Jukebox.h"
#include <cstring>
#include "SGP20R.h"

/**
 * @brief	This is our entry point when we're calling jbox.make_native_object_rw from realtime_controller.lua.
 * @details	Note that we pass a parameter - the instance id. The code below demonstrates how to it up even though we 
 *			currently don't use it.
 */
void *JBox_Export_CreateNativeObject(const char *operation, const TJBox_Value *params, TJBox_UInt32 paramCount) {
	if( std::strcmp(operation, "Instance") == 0 ) {
		JBOX_TRACE("CreateNativeObject");
		JBOX_TRACE(operation);

		JBOX_ASSERT(paramCount == 1);
		//TJBox_Value instanceIDValue = JBox_MakeNumber(JBox_GetNumber(iParams[0]));
		TJBox_Value array[1];
		//array[0] = instanceIDValue;
		array[0] = JBox_MakeNumber(JBox_GetNumber(params[0]));
		JBOX_TRACEVALUES("instance ID = ^0", array, 1);

		return new SGP20R();
	}

	JBOX_ASSERT_MESSAGE(false, "Unknown operation passed to CreateNativeObject");
	return nullptr;
}

/** 
 * @brief	This is the callback we get from Reason/Recon to do our audio rendering
 */
void JBox_Export_RenderRealtime(void* privateState, const TJBox_PropertyDiff iPropertyDiffs[], TJBox_UInt32 iDiffCount) {
	if(privateState == nullptr) return;

	//JBOX_ASSERT(privateState != NULL);
	
	SGP20R *instance = reinterpret_cast<SGP20R*>(privateState);
	instance->renderBatch(iPropertyDiffs, iDiffCount);
}
