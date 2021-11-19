#include <algorithm>
#include <sg2100/stringview.hpp>
#include <sg2100/math.hpp>
#include <sg2100/sourcelocation.hpp>
#include <sg2100/util/parsefloat.hpp>
#include <sg2100/util/stringutil.hpp>
#include "wavetable.hpp"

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
	for( const auto &evt : inEvents ) {
		const char *paramName;
		switch( evt->getType() ) {
		case Event::Type::CHANNEL_CONFIG:
			outEvents.emplace_back(new ChannelConfigurationEvent(1));
			break;
		case Event::Type::MQTT:
		{
			const std::vector<std::string> &args = evt->getArgs();
			assert( !args.empty() );
			if( (paramName = sg2100::util::startsWith(args[0].c_str(), this->mqttPrefix.c_str())) != nullptr ) {
				if( strcmp(paramName, "pitch") == 0 ) {
					if( args.size() >= 2 ) {
						try {
							this->frequency = (float)sg2100::util::parseFloat(args[1], sg2100::SourceLocation<sg2100::StringView>(args[0], 1, 1));
						} catch( std::runtime_error &e ) {
							SG_WARN("SimpleWavetableSynth::processEvents", "Failed to parse %s value, '%s': %s", args[0].c_str(), args[1].c_str(), e.what());
						}
					}
				} else if(strcmp(paramName, "oversampling") == 0) {
					if(args.size() >= 2) {
						try {
							this->oversampling = std::max(1, (int)sg2100::util::parseFloat(args[1], sg2100::SourceLocation<sg2100::StringView>(args[0], 1, 1)));
						} catch(std::runtime_error &e) {
							SG_WARN("SimpleWavetableSynth::processEvents", "Failed to parse %s value, '%s': %s", args[0].c_str(), args[1].c_str(), e.what());
						}
					}
				} else {
					SG_WARN("SimpleWavetableSynth::processEvents", "Unrecognized parameter name: '%s'", paramName);
				}
				break;
			}
			goto forward;
		}
		default:
		forward:
			outEvents.push_back(evt);
		}
	}
	
}

void SimpleWavetableSynth::processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) {
	SG_TRACE("SimpleWavetableSynth", "processSamples(%zu, %f)...", sampleCount, sampleRate);
	assert(this->oversampling >= 1);
	const SimpleWavetable *wt = this->wavetable.get();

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
			float v = wt->getAverage(phase, subsampleOffsetScale, this->oversampling);
			//SG_TRACE("SimpleWavetableSynth", "processSamples(): at phase %f, out[%zu] = wt(%f,...) = %f...", phase, i, phase, v);
			out[i] = v;
		}
	}
	this->phaseTracker.fastForward(sampleCount);
	SG_TRACE("SimpleWavetableSynth", "processSamples(): done");
}
