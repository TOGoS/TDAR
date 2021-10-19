#include "smoother.hpp"

using Smoother = sg2100::spf18::builtins::Smoother;
using EventList = sg2100::spf18::EventList;
using SampleData = sg2100::spf18::SampleData;

void Smoother::processEvents(const EventList &inEvents, EventList &outEvents) {
	for( const auto &evt : inEvents ) {
		switch( evt->getType() ) {
		case Event::Type::CHANNEL_CONFIG:
			outEvents.push_back(evt); // Because output should match input
			break;
		}
	}
}
void Smoother::processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) {
	this->averages.resize(inSamples.channelCount);
	const float wet = this->wet;
	const float dry = 1 - wet;
	for( size_t c=0; c<outSamples.channelCount; ++c ) {
		float *outData = outSamples.sampleArrays[c].data;
		if( c >= inSamples.channelCount ) {
			// Just emit zeroes for any extra channels
			for( size_t t=0; t<sampleCount; ++t ) {
				outData[t] = 0;
			}
		} else {
			float &average = this->averages[c];
			float *inData = inSamples.sampleArrays[c].data;
			for( size_t t=0; t<sampleCount; ++t ) {
				average = outData[t] = average * wet + inData[t] * dry;
			}
		}
	}
}
