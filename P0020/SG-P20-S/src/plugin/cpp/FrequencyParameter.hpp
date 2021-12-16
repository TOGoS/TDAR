#include "version.h"
#include "public.sdk/source/vst/vstparameters.h"

SG_PLUGIN_NAMESPACE_OPEN

// GainParameter was copied directly from the AGain example in the VST3 SDK
class FrequencyParameter : public Steinberg::Vst::Parameter
{
public:
	FrequencyParameter(int32_t flags, int32_t id);

	void toString(Steinberg::Vst::ParamValue normValue, Steinberg::Vst::String128 string) const SMTG_OVERRIDE;
	bool fromString(const Steinberg::Vst::TChar *string, Steinberg::Vst::ParamValue& normValue) const SMTG_OVERRIDE;
};

SG_PLUGIN_NAMESPACE_CLOSE
