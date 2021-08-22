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

#define RELEASE_NUMBER_STR "0"
#define RELEASE_NUMBER_INT 0

#define BUILD_NUMBER_STR "1" // Build number to be sure that each result could be identified.
#define BUILD_NUMBER_INT 1

#define PROCESSOR_UUID_WORDS  0x068268c4, 0x5c6e4b80, 0xa32811d9, 0x3ae45afd
#define CONTROLLER_UUID_WORDS 0x45eb2578, 0x200a40e3, 0x8bbff955, 0xaf465233

// Version with build number (example "1.0.3.342")
#define FULL_VERSION_STR MAJOR_VERSION_STR "." SUB_VERSION_STR "." RELEASE_NUMBER_STR "." BUILD_NUMBER_STR

// Version without build number (example "1.0.3")
#define VERSION_STR MAJOR_VERSION_STR "." SUB_VERSION_STR "." RELEASE_NUMBER_STR

#define stringOriginalFilename	"P0008C.vst3"
#if SMTG_PLATFORM_64
#define stringFileDescription	"P0008C VST3 (64Bit)"
#else
#define stringFileDescription   "P0008C VST3"
#endif

#define stringCompanyName       "SynthGen, LLC"
#define stringCompanyUrl        "http://synthgen.nuke24.net/"
#define stringCompanyEmail      "synthgen@nuke24.net"
#define stringLegalCopyright    "Copyright(c) 2021 SynthGen, LLC."
#define stringLegalTrademarks   "VST is a trademark of Steinberg Media Technologies GmbH"

#define stringPluginName "P0008C"
