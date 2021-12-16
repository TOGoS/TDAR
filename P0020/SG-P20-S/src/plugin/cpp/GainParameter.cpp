#include "GainParameter.hpp"
#include "public.sdk/source/vst/vstparameters.h"
#include "pluginterfaces/base/ustring.h"
#include "pluginterfaces/base/fstrdefs.h"
#include "base/source/fstring.h"

namespace Vst = Steinberg::Vst;

//------------------------------------------------------------------------
// GainParameter Implementation
//------------------------------------------------------------------------
SG_PLUGIN_NAMESPACE::GainParameter::GainParameter(int32_t flags, int32_t id, LinearParameterValueCodec<double> codec)
	: codec(codec)
{
	Steinberg::UString(info.title, USTRINGSIZE(info.title)).assign(USTRING("Gain"));
	Steinberg::UString(info.units, USTRINGSIZE(info.units)).assign(USTRING("dB"));

	info.flags = flags;
	info.id = id;
	info.stepCount = 0;
	info.defaultNormalizedValue = 0.5f;
	info.unitId = 0;
}

//------------------------------------------------------------------------
void SG_PLUGIN_NAMESPACE::GainParameter::toString(Vst::ParamValue normValue, Vst::String128 string) const
{
	char text[32];
	if(normValue > 0.0001)
	{
		sprintf(text, "%.2f", 20 * log10f(codec.decode(normValue)));
	}
	else
	{
		strcpy(text, "-oo");
	}

	Steinberg::UString(string, 128).fromAscii(text);
}

//------------------------------------------------------------------------
bool SG_PLUGIN_NAMESPACE::GainParameter::fromString(const Vst::TChar *string, Vst::ParamValue& normValue) const
{
	Steinberg::String wrapper((Vst::TChar*)string); // don't know buffer size here!
	double tmp = 0.0;
	if(wrapper.scanFloat(tmp))
	{
		// allow only values between -oo and 0dB
		if(tmp > 0.0)
		{
			tmp = -tmp;
		}

		normValue = expf(logf(10.f) *(float)codec.encode(tmp) / 20.f);
		return true;
	}
	return false;
}
