#ifndef SG2100_SPF18_H
#define SG2100_SPF18_H

#include <string>
#include <vector>
#include <variant>

// Simple processing framework!!
namespace sg2100 { namespace spf18 {

struct SampleArray {
	float *data; // Not 'owned'
	SampleArray() = delete;
	SampleArray(float *data) : data(data) {}
};
struct SampleData {
	const size_t channelCount;
	SampleArray * const sampleArrays;
	SampleData() = delete;
	SampleData(size_t channelCount, SampleArray * const sampleArrays) : channelCount(channelCount), sampleArrays(sampleArrays) {}
};

struct CommandEvent {
	std::vector<std::string> args;
};

// May want to just make things virtual
// as a simpler and more extensible alternative to using std::variant.
using Event = std::variant<CommandEvent>;
		
class Processor {
public:
	/** Process events and samples.  You may assume that incoming events happen before the first sample */
	virtual void process(const std::vector<Event> &inEvents, size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, std::vector<Event> &outEvents) { }
};

}}

#endif
