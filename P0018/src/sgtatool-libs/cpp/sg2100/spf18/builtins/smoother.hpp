#ifndef SG2100_SPF18_BUILTINS_SMOOTHER_H
#define SG2100_SPF18_BUILTINS_SMOOTHER_H

#include <sg2100/spf18.hpp>

namespace sg2100 { namespace spf18 { namespace builtins {

// Example processor
class Smoother : public Processor {
	float wet = 0;
	float averages[16]; // Up to 16 channels!!
	virtual void processEvents(const std::vector<Event> &inEvents, std::vector<Event> &outEvents) override;
	virtual void processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, std::vector<Event> &outEvents) override;
};

}}}

#endif
