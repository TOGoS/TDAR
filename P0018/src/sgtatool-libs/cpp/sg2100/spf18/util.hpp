#ifndef SG2100_SPF18_UTIL_HPP
#define SG2100_SPF18_UTIL_HPP

#include <sg2100/spf18.hpp>

namespace sg2100 { namespace spf18 {
	void channelConfigurationFromEvents(const EventList &events, ChannelConfiguration &channelConfig);
	void passEvents(const EventList &inEvents, EventList &outEvents);
	void passSamples(size_t sampleCount, const SampleData &inSamples, SampleData outSamples);

	/**
	 * When hosting a Processor, you'll need to give it SampleData.
	 * SampleArrayBuffer can efficiently (without calling malloc except
	 * when required space increases) provide SampleArrays in cases
	 * where sample data will be used locally and then no longer needed.
	 */
	class SampleArrayBuffer {
		std::vector<float> samples;
		std::vector<SampleArray> sampleArrays;
		size_t allocatedSamples;
		size_t requiredSamples;
		size_t allocatedArrays;
		size_t requiredArrays;
	public:
		SampleArrayBuffer() { this->reset(); }
		/**
		 * Indicates that we're done with any previous allocations and want to start over.
		 * Invalidates any allocated SampleData
		 */
		void reset();
		/** Indicate to the buffer an additional set of samples that will be needed */
		void preallocateSampleData(size_t channelCount, size_t duration);
		/**
		 * Create a SampleData with pointers that point to the internal buffer.
		 * In order to ensure there is space, always call preallocateSampleData for all
		 * needed SampleData buffers before the first call to allocateSampleData.
		 */
		SampleData allocateSampleData(size_t channelCount, size_t duration);
	};
}}

#endif
