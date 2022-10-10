#include "version.h"
#include "paraminfo.h"

SG_PLUGIN_NAMESPACE_OPEN

OctfreqParameterInfo octfreqParameterInfo;
GainParameterInfo gainParameterInfo;



class ParamInfoInitializer {
public:
	ParamInfoInitializer();
};

ParamInfoInitializer::ParamInfoInitializer() {
	octfreqParameterInfo.minOctaves = -8;
	octfreqParameterInfo.maxOctaves = +8;
	octfreqParameterInfo.rootFrequency = 440;

	gainParameterInfo.minGain = 0;
	gainParameterInfo.maxGain = 1.25;
}

ParamInfoInitializer pi;

SG_PLUGIN_NAMESPACE_CLOSE