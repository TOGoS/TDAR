#include "wavetable.hpp"
#include <sg2100/math.hpp>

using ChannelConfigurationEvent = sg2100::spf18::ChannelConfigurationEvent;
using EventList = sg2100::spf18::EventList;
using SimpleWavetableSynth = sg2100::spf18::builtins::SimpleWavetableSynth;
using SampleData = sg2100::spf18::SampleData;
using SampleArray = sg2100::spf18::SampleArray;

void sg2100::spf18::builtins::initSawtooth(float *data, size_t nSamples) {
	if( nSamples == 0 ) return;

	data[0] = 0;
	size_t slopeLength = nSamples - 1;
	for( size_t i=0; i<nSamples; ++i ) {
		data[i] = 1.0f - (2.0f * sg2100::math::sampleIndexToInstant(i)) / nSamples;
	}
}

void SimpleWavetableSynth::processEvents(const EventList &inEvents, EventList &outEvents) {
	outEvents.emplace_back(new ChannelConfigurationEvent(1));
}

static float asSubsampleOffsets1[1] = {1 / 2.0f};
static float asSubsampleOffsets2[2] = {1 / 4.0f, 3 / 4.0f};
static float asSubsampleOffsets4[4] = {1/8.0f, 3/8.0f, 5/8.0f, 7/8.0f};
static float asSubsampleOffsets8[8] = {1 / 16.0f, 3 / 16.0f, 5 / 16.0f, 7 / 16.0f, 9/16.0f, 11/16.0f, 13/16.0f, 15/16.0f};
static float asSubsampleOffsets16[16] = {
	1 / 32.0, 3 / 32.0f, 5 / 32.0f, 7 / 32.0f, 9 / 32.0f, 11 / 32.0f, 13 / 32.0f, 15 / 32.0f,
	17 / 32.0, 19 / 32.0f, 21 / 32.0f, 23 / 32.0f, 25 / 32.0f, 27 / 32.0f, 29 / 32.0f, 31 / 32.0f,
};

const float *getSubsampleOffsets(int count) {
	switch(count) {
	case  1: return asSubsampleOffsets1;
	case  2: return asSubsampleOffsets2;
	case  4: return asSubsampleOffsets4;
	case  8: return asSubsampleOffsets8;
	case 16: return asSubsampleOffsets16;
	default:
		throw std::runtime_error(sg2100::sgtatool::ssprintf("Invalid subsample count: %d", count));
	}
}

void SimpleWavetableSynth::processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) {
	SG_TRACE("SimpleWavetableSynth", "processSamples(%zu, %f)...", sampleCount, sampleRate);
	const SimpleWavetable *wt = this->wavetable.get();

	int subsampleCount = 4;
	float oversampleRange = 1;
	// At higher frequencies, more oversampling is needed.
	// Maybe a solution would be to sample from each sample of the underlying wavetable,
	// and weight the samples at the edges?
  // Basically, do piecewise integration?
	// That would give us a 'perfect' average.
	// But for anti-aliasing, is that actually what we want?
	// Or do we want to somehow 'band limit' the underlying waveform?
	// Alternatively, we could just make sure that the frequency we actually use
	// evenly divides into the sample rate.

	// How far through the wave do we move each sample?
	float frequencyPerSample = this->frequency / sampleRate;
	float subsampleOffsetScale = oversampleRange * frequencyPerSample;
	SG_TRACE("SimpleWavetableSynth", "frequency:%f, sampleRate:%f, frequencyPerSample:%f, oversampleRange:%f, subsampleOffsetScale:%f",
		frequency, sampleRate, frequencyPerSample, oversampleRange, subsampleOffsetScale);
	const float *asSubsampleOffsets = getSubsampleOffsets(subsampleCount);
	this->phaseTracker.setFrequency(frequencyPerSample);
	if( outSamples.channelCount >= 1 && wt != nullptr ) {
		SG_TRACE("SimpleWavetableSynth", "processSamples(): %zu channels, %zu samples, and there is a wavetable!", outSamples.channelCount, sampleCount);
		float *out = outSamples.sampleArrays[0].data;
		for( size_t i=0; i<sampleCount; ++i ) {
			//SG_TRACE("SimpleWavetableSynth", "processSamples(): Getting phase for sample %zu", i);
			float phase = (float)this->phaseTracker.phaseAt(i);
			//SG_TRACE("SimpleWavetableSynth", "processSamples(): Getting value at phase %f", phase);
			float v = wt->getAverage(phase, asSubsampleOffsets, subsampleCount, subsampleOffsetScale);
			//SG_TRACE("SimpleWavetableSynth", "processSamples(): at phase %f, out[%zu] = wt(%f,...) = %f...", phase, i, phase, v);
			out[i] = v;
		}
	}
	this->phaseTracker.fastForward(sampleCount);
	SG_TRACE("SimpleWavetableSynth", "processSamples(): done");
}
