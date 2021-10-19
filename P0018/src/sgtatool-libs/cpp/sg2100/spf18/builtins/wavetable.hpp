#ifndef SG2100_SPF18_BUILTINS_WAVETABLE_H
#define SG2100_SPF18_BUILTINS_WAVETABLE_H

#include <sg2100/math.hpp>
#include <sg2100/spf18.hpp>
#include <vector>
#include <cassert>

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
		float getAverage(float x0, const float *offsets, size_t offsetCount, float offsetScale) const {
			assert(phaseLength <= data.size());
			//SG_TRACE("SimpleWavetable", "getAtAntialiased(%f, ..., %f, %f)", centerX, offsetCount, offsetScale);
			float sum = 0;
			for( size_t o=0; o<offsetCount; ++o ) {
				float x = x0 + offsets[o] * offsetScale;
				//SG_TRACE("SimpleWavetable", "getAtAntialiased(): offset %zu = %f, and x = %f", i, offsets[offsetCount], x);
				
				// if they ask for what's at 0.5 samples into the wavetable,
				// that corresponds to index 0.
				// Subtract 0.5 so that from here on we can pretend that sample data
				// corresponds to integer indexes:
				float i = sg2100::math::sampleInstantToIndex(x * phaseLength);
				float flooredI = std::floor(i);
				float subI = i - flooredI;
				size_t x0 = sg2100::math::flooredDivisionModulo((ptrdiff_t)flooredI, phaseLength);
				size_t x1 = sg2100::math::flooredDivisionModulo((ptrdiff_t)x0, phaseLength);
				assert(x0 < phaseLength);
				assert(x1 < phaseLength);
				float v0 = data[x0];
				float v1 = data[x1];
				float v = v0 * (1 - subI) + v1 * (subI);
				sum += v;
			}
			return sum / offsetCount;
		}
	};

	void initSawtooth(float *data, size_t nSamples);

	/** A simple (but relatively precise and anti-aliased) monophonic sawtooth wave generator */
	class SimpleWavetableSynth : public Processor {
		PhaseTracker phaseTracker;
	public:
		std::shared_ptr<const SimpleWavetable> wavetable;
		float frequency;
		virtual void processEvents(const EventList &inEvents, EventList &outEvents) override;
		virtual void processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) override;
	};
}}}

#endif
