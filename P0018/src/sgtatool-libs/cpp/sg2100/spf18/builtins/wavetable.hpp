#ifndef SG2100_SPF18_BUILTINS_WAVETABLE_H
#define SG2100_SPF18_BUILTINS_WAVETABLE_H

#include <cassert>
#include <cstddef>
#include <sg2100/math.hpp>
#include <sg2100/spf18.hpp>
#include <vector>

namespace sg2100 { namespace spf18 { namespace builtins {
	class PhaseTracker {
		size_t snapshotTime = 0;
		double snapshotPhase = 0;
		size_t currentTime = 0;
		double frequency = 440 / 44100;
	public:
		void updateSnapshot() {
			snapshotPhase = snapshotPhase + (currentTime - snapshotTime) * frequency;
			snapshotTime  = currentTime;
		}
		void fastForward(ptrdiff_t duration) {
			currentTime += duration;
			if( std::abs((ptrdiff_t)(currentTime - snapshotTime)) > 0x10000 ) {
				updateSnapshot();
			}
		}
		void setFrequency(float frequency) {
			updateSnapshot();
			this->frequency = frequency;
		}
		double phaseAt(ptrdiff_t offset) const {
			return snapshotPhase + (ptrdiff_t)(offset + currentTime - snapshotTime) * frequency;
		}
	};

	// TODO: Move to a dedicated SG2100 library
	class SimpleWavetable {
		std::vector<float> data; // Each float represents the value at t=i+0.5!
		size_t phaseLength; // Length, in samples, of a single phase.
	public:
		SimpleWavetable(std::vector<float> &&data, size_t phaseLength) : data(std::move(data)), phaseLength(phaseLength) {
			assert(this->data.data() != nullptr);
			assert(phaseLength <= this->data.size());
		}
		SimpleWavetable(std::vector<float> &&data) : data(std::move(data)) {
			this->phaseLength = this->data.size();
			assert(this->data.data() != nullptr);
			assert(phaseLength == this->data.size());
		}
		/** Approximate average value between from phase0 and phase0+length using subsampleCount samples */
		float getAverage(float phase0, float length, size_t subsampleCount) const {
			assert(phaseLength <= data.size());
			//SG_TRACE("SimpleWavetable", "getAtAntialiased(%f, ..., %f, %f)", centerX, offsetCount, offsetScale);
			float sum = 0;
			float subPhaseDelta = length / subsampleCount;
			float subPhase0 = phase0 + subPhaseDelta / 2;

			for( size_t o=0; o<subsampleCount; ++o ) {
				float phase = subPhase0 + (o * subPhaseDelta);
				//SG_TRACE("SimpleWavetable", "getAtAntialiased(): offset %zu = %f, and x = %f", i, offsets[offsetCount], x);
				
				// Calculate sample indexes.  Note that sample at index 0 represents t = 0.5samples.
				float i = sg2100::math::sampleInstantToIndex(phase * phaseLength);
				float flooredI = std::floor(i);
				float subI = i - flooredI;
				size_t i0 = sg2100::math::flooredDivisionModulo((ptrdiff_t)flooredI, (ptrdiff_t)phaseLength);
				size_t i1 = sg2100::math::flooredDivisionModulo((ptrdiff_t)i0+1, (ptrdiff_t)phaseLength);
				assert(i0 < phaseLength);
				assert(i1 < phaseLength);
				// Interpolate
				float v0 = data[i0];
				float v1 = data[i1];
				float v = v0 * (1 - subI) + v1 * (subI);
				sum += v;
			}
			return sum / subsampleCount;
		}
	};

	void initSawtooth(float *data, size_t nSamples);

	/** A simple (but relatively precise and anti-aliased) monophonic sawtooth wave generator */
	class SimpleWavetableSynth : public Processor {
		std::string mqttPrefix = "wavetable/"; // TODO: Make configurable
		PhaseTracker phaseTracker;
	public:
		std::shared_ptr<const SimpleWavetable> wavetable;
		float frequency;
		unsigned int oversampling = 1; // Must be at least 1!!

		virtual void processEvents(const EventList &inEvents, EventList &outEvents) override;
		virtual void processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) override;
	};
}}}

#endif
