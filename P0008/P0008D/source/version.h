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

#define BUILD_NUMBER_STR "3" // Build number to be sure that each result could be identified.
#define BUILD_NUMBER_INT 3

#define PROCESSOR_UUID_WORDS  0xc3733e8d, 0xbb034448, 0xbcc15bfd, 0x49b21647
#define CONTROLLER_UUID_WORDS 0x156b6bf9, 0x86dc4ee1, 0x87639366, 0x5ff8eea9

// Version with build number (example "1.0.3.342")
#define FULL_VERSION_STR MAJOR_VERSION_STR "." SUB_VERSION_STR "." RELEASE_NUMBER_STR "." BUILD_NUMBER_STR

// Version without build number (example "1.0.3")
#define VERSION_STR MAJOR_VERSION_STR "." SUB_VERSION_STR "." RELEASE_NUMBER_STR

#define stringOriginalFilename	"P0008D.vst3"
#if SMTG_PLATFORM_64
#define stringFileDescription	"P0008D VST3 (64Bit)"
#else
#define stringFileDescription   "P0008D VST3"
#endif

#define stringCompanyName       "SynthGen, LLC"
#define stringCompanyUrl        "http://synthgen.nuke24.net/"
#define stringCompanyEmail      "synthgen@nuke24.net"
#define stringLegalCopyright    "Copyright(c) 2021 SynthGen, LLC."
#define stringLegalTrademarks   "VST is a trademark of Steinberg Media Technologies GmbH"

#define stringPluginName "P0008D"
