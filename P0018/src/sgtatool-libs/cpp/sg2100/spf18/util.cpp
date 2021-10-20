#include <cassert>
#include <sg2100/log.hpp>
#include <sg2100/spf18/util.hpp>

void sg2100::spf18::channelConfigurationFromEvents( const EventList &events, ChannelConfiguration &channelConfig ) {
	using EventType = sg2100::spf18::Event::Type;
	SG_TRACE("channelConfigurationFromEvents", "iterating over events to find channel configuration...");
	for( const auto &evt : events ) {
		if( evt.get() == nullptr ) {
			SG_DEBUG("channelConfigurationFromEvents", "Oh no, event pointer was null :(");
		}
		switch(evt->getType()) {
		case EventType::CHANNEL_CONFIG:
			SG_TRACE("channelConfigurationFromEvents", "Found a %s event!", eventTypeName(evt->getType()));
			channelConfig = evt->getChannelConfig();
			break;
		default:
			SG_TRACE("channelConfigurationFromEvents", "Ignoring %s event", eventTypeName(evt->getType()));
		}
	}
	SG_TRACE("channelConfigurationFromEvents", "done iterating");
}

void sg2100::spf18::passEvents(const EventList &inEvents, EventList &outEvents) {
	for(const auto &e : inEvents) outEvents.push_back(e);
}

void sg2100::spf18::passSamples(size_t sampleCount, const SampleData &inSamples, SampleData outSamples) {
	for(size_t c = 0; c < outSamples.channelCount; ++c) {
		float *outData = outSamples.sampleArrays[c].data;
		if(c >= inSamples.channelCount) {
			// Just emit zeroes for any extra channels
			for(size_t t = 0; t < sampleCount; ++t) {
				outData[t] = 0;
			}
		} else {
			float *inData = inSamples.sampleArrays[c].data;
			for(size_t t = 0; t < sampleCount; ++t) {
				outData[t] = inData[t];
			}
		}
	}
}

using SampleArrayBuffer = sg2100::spf18::SampleArrayBuffer;
using SampleData = sg2100::spf18::SampleData;
using SampleArray = sg2100::spf18::SampleArray;

void SampleArrayBuffer::reset() {
	this->requiredArrays = 0;
	this->allocatedArrays = 0;
	this->requiredSamples = 0;
	this->allocatedSamples = 0;
}
void SampleArrayBuffer::preallocateSampleData(size_t channelCount, size_t duration) {
	assert(this->allocatedSamples == 0);
	assert(this->allocatedArrays == 0);
	this->requiredArrays += channelCount;
	this->requiredSamples += channelCount * duration;
}
SampleData SampleArrayBuffer::allocateSampleData(size_t channelCount, size_t duration) {
	assert(this->allocatedArrays + channelCount <= this->requiredArrays);
	assert(this->allocatedSamples + channelCount * duration <= this->requiredSamples);

	if( this->allocatedSamples == 0 ) {
		this->samples.resize(this->requiredSamples);
		this->sampleArrays.resize(this->requiredArrays);
		// Go ahead and initialize all the arrays while we're here
		float *arrayData = this->samples.data();
		for( size_t a=0; a<channelCount; ++a ) {
			this->sampleArrays[a].data = arrayData;
			arrayData += duration;
		}
	}

	SampleData sd(channelCount, &this->sampleArrays[this->allocatedArrays]);

	this->allocatedArrays += channelCount;
	this->allocatedSamples += channelCount * duration;

	return sd;
}
