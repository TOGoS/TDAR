#include "version.h"
#include "LinearParameterValueCodec.hpp"

SG_PLUGIN_NAMESPACE_OPEN

struct GainParameterInfo {
	float minGain;
	float maxGain;
	template<typename Number>
	LinearParameterValueCodec<Number> getCodec() {
		return LinearParameterValueCodec<Number>(minGain, maxGain);
	}
};

struct OctfreqParameterInfo {
	float rootFrequency;
	float minOctaves;
	float maxOctaves;
	template<typename Number>
	LinearParameterValueCodec<Number> getCodec() {
		return LinearParameterValueCodec<Number>(minOctaves, maxOctaves);
	}
};



enum ParamIDs {
	PARAM_GAIN = 1,
	PARAM_FREQUENCY = 2,
};

extern GainParameterInfo gainParameterInfo; 
extern OctfreqParameterInfo octfreqParameterInfo;


SG_PLUGIN_NAMESPACE_CLOSE
