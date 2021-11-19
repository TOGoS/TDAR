#ifndef SG2100_SPF18_BUILTINS_CHAIN_H
#define SG2100_SPF18_BUILTINS_CHAIN_H

#include <sg2100/spf18.hpp>
#include <sg2100/spf18/util.hpp>
#include <vector>

namespace sg2100 { namespace spf18 { namespace builtins {

/** A chain or 'pipeline' or processors; input -> proc0 -> proc1 -> proc2 -> ... -> output */
class Chain : public Processor {
	std::vector<ChannelConfiguration> channelConfigs; // Desired output configuration for each processor
  EventList tempEventList1;
  EventList tempEventList2;
  SampleArrayBuffer tempSampleBuffer;
  std::vector<ProcessorPtr> processors;
public:
	Chain(std::vector<ProcessorPtr> &&processors) : processors(std::move(processors)) { }

	virtual void processEvents(const EventList &inEvents, EventList &outEvents) override;
	virtual void processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) override;

  virtual bool isEventNoOp() const override { return this->processors.empty(); }
  virtual bool isSampleNoOp() const override { return this->processors.empty(); }
};

}}}

#endif
