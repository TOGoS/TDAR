#include <cmath>
#include "version.h"
#include "OctfreqParameter.hpp"
#include "public.sdk/source/vst/vstparameters.h"
#include "pluginterfaces/base/ustring.h"
#include "pluginterfaces/base/fstrdefs.h"
#include "base/source/fstring.h"

namespace Vst = Steinberg::Vst;

SG_PLUGIN_NAMESPACE::OctfreqParameter::OctfreqParameter(int32_t flags, int32_t id, LinearParameterValueCodec<double> codec)
	: codec(codec)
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
void SG_PLUGIN_NAMESPACE::OctfreqParameter::toString(Vst::ParamValue normValue, Vst::String128 string) const
{
	char text[32];
	if(normValue > 0.0001)
	{
		sprintf(text, "%.2f", this->rootFrequency * powf(2.0f, this->codec.decode(normValue)));
	}
	else
	{
		strcpy(text, "0");
	}

	Steinberg::UString(string, 128).fromAscii(text);
}

//------------------------------------------------------------------------
bool SG_PLUGIN_NAMESPACE::OctfreqParameter::fromString(const Vst::TChar *string, Vst::ParamValue& normValue) const
{
	Steinberg::String wrapper((Vst::TChar*)string); // don't know buffer size here!
	double tmp = 0.0;
	if(wrapper.scanFloat(tmp))
	{
		if( tmp == 0 ) {
			normValue = 0;
		} else {
			normValue = this->codec.encode(std::log2f(tmp / this->rootFrequency));
		}
		return true;
	}
	return false;
}
