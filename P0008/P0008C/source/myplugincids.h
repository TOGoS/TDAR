//------------------------------------------------------------------------
// Copyright(c) 2021 SynthGen, LLC.
//------------------------------------------------------------------------

#pragma once

#include "pluginterfaces/base/funknown.h"
#include "pluginterfaces/vst/vsttypes.h"
#include "version.h"

namespace sg2100 { namespace p0008c {
//------------------------------------------------------------------------
static const Steinberg::FUID kP0008CProcessorUID  (PROCESSOR_UUID_WORDS);
static const Steinberg::FUID kP0008CControllerUID (CONTROLLER_UUID_WORDS);

#define P0008CVST3Category "Instrument"

//------------------------------------------------------------------------
}} // namespace sg2100::p0008c
