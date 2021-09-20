#ifndef SG2100_SPF18_H
#define SG2100_SPF18_H

#include <string>
#include <vector>
#include <variant>

// Simple processing framework!!
namespace sg2100 { namespace spf18 {

struct SampleArray {
	float *data;
};
struct SampleData {
	const int channelCount;
	SampleArray * const sampleArrays;
};

struct CommandEvent {
	std::vector<std::string> args;
};

// May want to just make things virtual
// as a simpler and more extensible alternative to using std::variant.
using Event = std::variant<CommandEvent>;
		
class Processor {
public:
	virtual void processEvents(const std::vector<Event> &inEvents, std::vector<Event> &outEvents) {}
	virtual void processSamples(int sampleCount, float sampleRate, const SampleData inSamples, SampleData outSamples, std::vector<Event> outEvents) {}
};

}}

#endif
