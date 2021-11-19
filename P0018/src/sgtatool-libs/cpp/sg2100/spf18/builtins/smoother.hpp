#ifndef SG2100_SPF18_BUILTINS_SMOOTHER_H
#define SG2100_SPF18_BUILTINS_SMOOTHER_H

#include <sg2100/spf18.hpp>
#include <vector>

namespace sg2100 { namespace spf18 { namespace builtins {

/** A naive moving-average smoother */
class Smoother : public Processor {
	float wet = 0; // Wet ratio per sample; dry is simply 1-wet.
	ChannelConfiguration channelConfig;
	std::vector<float> averages;
public:
	virtual void processEvents(const EventList &inEvents, EventList &outEvents) override;
	virtual void processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) override;
};

}}}

#endif
