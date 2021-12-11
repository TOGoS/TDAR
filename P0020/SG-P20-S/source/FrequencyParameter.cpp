#include "FrequencyParameter.hpp"
#include "public.sdk/source/vst/vstparameters.h"
#include "pluginterfaces/base/ustring.h"
#include "pluginterfaces/base/fstrdefs.h"
#include "base/source/fstring.h"

namespace Vst = Steinberg::Vst;

//------------------------------------------------------------------------
// GainParameter Implementation
//------------------------------------------------------------------------
SG_PLUGIN_NAMESPACE::FrequencyParameter::FrequencyParameter(int32_t flags, int32_t id)
{
	Steinberg::UString(info.title, USTRINGSIZE(info.title)).assign(USTRING("Frequency"));
	Steinberg::UString(info.units, USTRINGSIZE(info.units)).assign(USTRING("Hz"));

	info.flags = flags;
	info.id = id;
	info.stepCount = 0;
	info.defaultNormalizedValue = 0.5f;
	info.unitId = 0;
}

//------------------------------------------------------------------------
void SG_PLUGIN_NAMESPACE::FrequencyParameter::toString(Vst::ParamValue normValue, Vst::String128 string) const
{
	char text[32];
	if(normValue > 0.0001)
	{
		sprintf(text, "%.2f", 440 * powf(2.0f, (normValue - 0.5) * 8));
	}
	else
	{
		strcpy(text, "0");
	}

	Steinberg::UString(string, 128).fromAscii(text);
}

//------------------------------------------------------------------------
bool SG_PLUGIN_NAMESPACE::FrequencyParameter::fromString(const Vst::TChar *string, Vst::ParamValue& normValue) const
{
	Steinberg::String wrapper((Vst::TChar*)string); // don't know buffer size here!
	double tmp = 0.0;
	if(wrapper.scanFloat(tmp))
	{
		if( tmp == 0 ) {
			normValue = 0;
		} else {
			normValue = 0.5 + std::log2f(tmp / 440) / 8;
		}
		return true;
	}
	return false;
}
