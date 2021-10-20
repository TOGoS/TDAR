#include <cassert>
#include <sg2100/log.hpp>
#include <sg2100/spf18/builtins/chain.hpp>
#include <sg2100/spf18/util.hpp>

using Chain = sg2100::spf18::builtins::Chain;
using EventList = sg2100::spf18::EventList;
using SampleData = sg2100::spf18::SampleData;

void Chain::processEvents(const EventList &inEvents, EventList &outEvents) {
	if( this->processors.size() == 0 ) {
		for( const auto &evt : inEvents ) {
			SG_TRACE("Chain::processEvents", "No processors, so passing %s", evt->describe().c_str());
			outEvents.push_back(evt);
		}
		return;
	}

	this->channelConfigs.resize(this->processors.size()-1);
	for( size_t p = 0; p < this->processors.size(); ++p ) {
		bool isFirst = p == 0;
		bool isLast  = p == this->processors.size() - 1;
		const EventList &inEventz = isFirst ? inEvents : p % 1 == 0 ? this->tempEventList2 : this->tempEventList1;
		EventList &outEventz      = isLast ? outEvents : p % 1 == 0 ? this->tempEventList1 : this->tempEventList2;

		outEventz.clear();
		this->processors[p]->processEvents(inEventz, outEventz);
		if( !isLast ) {
			sg2100::spf18::channelConfigurationFromEvents(outEventz, this->channelConfigs[p]);
		}
	}
}
void Chain::processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) {
	if(this->processors.size() == 0) {
		sg2100::spf18::passSamples(sampleCount, inSamples, outSamples);
		return;
	}

	assert(this->channelConfigs.size() == this->processors.size() - 1);

	this->tempSampleBuffer.reset();
	for(size_t p = 0; p < this->channelConfigs.size(); ++p) {
		this->tempSampleBuffer.preallocateSampleData(this->channelConfigs[p].channelCount, sampleCount);
	}

	// No internally-generated input events for the first in the chain
	this->tempEventList2.clear();

	SampleData inSampz = inSamples;
	for(size_t p = 0; p < this->processors.size(); ++p) {
		bool isLast  = p == this->processors.size() - 1;

		// srocessSamples can produce events!
		// So we need to collect and process them similar to as in processEvents...
		const EventList &inEventz = p % 1 == 0 ? this->tempEventList2 : this->tempEventList1;
		EventList &outEventz = isLast ? outEvents : p % 1 == 0 ? this->tempEventList1 : this->tempEventList2;
		SampleData outSampz = isLast ? outSamples : this->tempSampleBuffer.allocateSampleData(this->channelConfigs[p - 1].channelCount, sampleCount);

		outEventz.clear();
		this->processors[p]->processEvents(inEventz, outEventz);
		this->processors[p]->processSamples(sampleCount, sampleRate, inSampz, outSampz, outEventz);

		// ...and do our best to respect any channel configuration events generated.
		// They will not have any effect this time around, since their samples were already allocated.
		if( !isLast ) {
			sg2100::spf18::channelConfigurationFromEvents(outEventz, this->channelConfigs[p]);
			inSampz = outSampz;
		}
	}
}
