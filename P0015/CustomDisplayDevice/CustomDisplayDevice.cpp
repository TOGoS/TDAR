#include <cstdlib>
#include "Jukebox.h"

void* JBox_Export_CreateNativeObject(const char /*iOperation*/[], const TJBox_Value /*iParams*/[], TJBox_UInt32 /*iCount*/) {
	// No native object instance in this device
	return nullptr;
}

void JBox_Export_RenderRealtime(void* /*iPrivateState*/, const TJBox_PropertyDiff /*iPropertyDiffs*/[], TJBox_UInt32 /*iDiffCount*/) {
	// No audio rendering in this device
}
