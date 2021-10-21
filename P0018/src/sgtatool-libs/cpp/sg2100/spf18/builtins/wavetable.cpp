#include "wavetable.hpp"
#include <sg2100/math.hpp>
#include <sg2100/util/stringutil.hpp>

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
	this->phaseTracker.setFrequency(frequencyPerSample);
	if( outSamples.channelCount >= 1 && wt != nullptr ) {
		SG_TRACE("SimpleWavetableSynth", "processSamples(): %zu channels, %zu samples, and there is a wavetable!", outSamples.channelCount, sampleCount);
		float *out = outSamples.sampleArrays[0].data;
		for( size_t i=0; i<sampleCount; ++i ) {
			//SG_TRACE("SimpleWavetableSynth", "processSamples(): Getting phase for sample %zu", i);
			float phase = (float)this->phaseTracker.phaseAt(i);
			//SG_TRACE("SimpleWavetableSynth", "processSamples(): Getting value at phase %f", phase);
			float v = wt->getAverage(phase, subsampleOffsetScale, subsampleCount);
			//SG_TRACE("SimpleWavetableSynth", "processSamples(): at phase %f, out[%zu] = wt(%f,...) = %f...", phase, i, phase, v);
			out[i] = v;
		}
	}
	this->phaseTracker.fastForward(sampleCount);
	SG_TRACE("SimpleWavetableSynth", "processSamples(): done");
}
