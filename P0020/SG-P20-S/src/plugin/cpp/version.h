//------------------------------------------------------------------------
// Copyright(c) 2021 SynthGen, LLC.
//------------------------------------------------------------------------

#pragma once

#include "pluginterfaces/base/fplatform.h"

// Here you can define the version of your plug-in: "Major.Sub.Release.Build""
#define MAJOR_VERSION_STR "1"
#define MAJOR_VERSION_INT 1

#define SUB_VERSION_STR "0"
#define SUB_VERSION_INT 0

#define RELEASE_NUMBER_STR "1"
#define RELEASE_NUMBER_INT 1

#define BUILD_NUMBER_STR "4" // Build number to be sure that each result could be identified.
#define BUILD_NUMBER_INT 4

// Version with build number (example "1.0.3.342")
#define SG_PLUGIN_FULL_VERSION_STR MAJOR_VERSION_STR "." SUB_VERSION_STR "." RELEASE_NUMBER_STR "." BUILD_NUMBER_STR

// Version without build number (example "1.0.3")
#define SG_PLUGIN_VERSION_STR MAJOR_VERSION_STR "." SUB_VERSION_STR "." RELEASE_NUMBER_STR

// 'Nice' title of plugin
#define SG_PLUGIN_TITLE            "SG-P20-S"
#define SG_PLUGIN_CATEGORY         "Instrument"
// Namespace component under "sg2100" for the plugin:
#define SG_PLUGIN_NAMESPACE        sg2100::sgp20s
#define SG_PLUGIN_NAMESPACE_OPEN   namespace sg2100 { namespace sgp20s {
#define SG_PLUGIN_NAMESPACE_CLOSE  }}
#define SG_PLUGIN_PROCESSOR_CLASS_NAME  SGP20SProcessor
#define SG_PLUGIN_CONTROLLEr_CLASS_NAME SGP20SController
#define SG_PLUGIN_PROCESSOR_UUID_WORDS  0xc16ee84d, 0xefe1488e, 0xaca27f66, 0x6b149a7b
#define SG_PLUGIN_CONTROLLER_UUID_WORDS 0xc5bb3059, 0xe7b444c1, 0x8e066a6f, 0xfb89c982
// It seems that this must match the actual filename or some hosts
// (e.g. Ableton Live) won't be able to load it!
#define SG_PLUGIN_VST3_FILENAME    "SG-P20-S.vst3"
#define SG_PLUGIN_VST3_DESCRIPTION_BASE "SG-P20-S VST3"
#define SG_PLUGIN_COMPANY_NAME     "SynthGen, LLC"
#define SG_PLUGIN_COMPANY_URL      "http://synthgen.nuke24.net/"
#define SG_PLUGIN_COMPANY_EMAIL    "synthgen@nuke24.net"
#define SG_PLUGIN_COPYRIGHT_TEXT   "Copyright(c) 2021 SynthGen, LLC."
#define SG_PLUGIN_TRADEMARK_TEXT   "VST is a trademark of Steinberg Media Technologies GmbH"

// Is there some special magic to these?
#define stringOriginalFilename	SG_PLUGIN_VST3_FILENAME
#if SMTG_PLATFORM_64
#define SG_PLUGIN_VST3_DESCRIPTION SG_PLUGIN_VST3_DESCRIPTION_BASE " (64 bit)"
#else
#define SG_PLUGIN_VST3_DESCRIPTION SG_PLUGIN_VST3_DESCRIPTION_BASE " (32 bit)"
#endif
