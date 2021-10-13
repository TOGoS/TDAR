#include "wavetable.hpp"
#include <sg2100/math.hpp>

void sg2100::spf18::builtins::initSawtooth(float *data, size_t nSamples) {
	if( nSamples == 0 ) return;

	data[0] = 0;
	size_t slopeLength = nSamples - 1;
	for( size_t i=0; i<nSamples; ++i ) {
		data[i] = 1.0f - (2.0f * sg2100::math::sampleIndexToInstant(i)) / nSamples;
	}
}

using ChannelConfigurationEvent = sg2100::spf18::ChannelConfigurationEvent;
using SimpleWavetableSynth = sg2100::spf18::builtins::SimpleWavetableSynth;
using SampleData = sg2100::spf18::SampleData;
using SampleArray = sg2100::spf18::SampleArray;

void SimpleWavetableSynth::processEvents(const EventList &inEvents, EventList &outEvents) {
	outEvents.emplace_back(new ChannelConfigurationEvent(1));
}

static float asSubsampleOffsets4[4] = {1/8.0f, 3/8.0f, 5/8.0f, 7/8.0f};

void SimpleWavetableSynth::processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) {
	SG_TRACE("SimpleWavetableSynth", "processSamples(%zu, %f)...", sampleCount, sampleRate);
	const SimpleWavetable *wt = this->wavetable.get();
	float frequencyPerSample = this->frequency / sampleRate;
	this->phaseTracker.setFrequency(frequencyPerSample);
	if( outSamples.channelCount >= 1 && wt != nullptr ) {
		SG_TRACE("SimpleWavetableSynth", "processSamples(): %zu channels, %zu samples, and there is a wavetable!", outSamples.channelCount, sampleCount);
		float *out = outSamples.sampleArrays[0].data;
		for( size_t i=0; i<sampleCount; ++i ) {
			//SG_TRACE("SimpleWavetableSynth", "processSamples(): Getting phase for sample %zu", i);
			float phase = (float)this->phaseTracker.phaseAt(i);
			//SG_TRACE("SimpleWavetableSynth", "processSamples(): Getting value at phase %f", phase);
			float v = wt->getAverage(phase, asSubsampleOffsets4, 4, frequencyPerSample);
			SG_TRACE("SimpleWavetableSynth", "processSamples(): out[%zu] = wt(%f,...) = %f...", i, phase, v);
			out[i] = v;
		}
	}
	this->phaseTracker.fastForward(sampleCount);
	SG_TRACE("SimpleWavetableSynth", "processSamples(): done");
}
