#include "smoother.hpp"

using Smoother = sg2100::spf18::builtins::Smoother;

void Smoother::process(const std::vector<Event> &inEvents, size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, std::vector<Event> &outEvents) {
  for( size_t c=0; c<outSamples.channelCount; ++c ) {
		float *outData = outSamples.sampleArrays[c].data;
		if( c >= inSamples.channelCount ) {
			for( size_t t=0; t<sampleCount; ++t ) {
				outData[t] = 0;
			}
		} else {
			float *inData = inSamples.sampleArrays[c].data;
			for( size_t t=0; t<sampleCount; ++t ) {
				// TODO: Smooth it lol
				outData[t] = inData[t];
			}
		}
	}
}
