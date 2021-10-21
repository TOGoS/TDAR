#ifndef SG2100_SPF18_H
#define SG2100_SPF18_H

#include <cstddef>
#include <memory>
#include <sg2100/log.hpp>
#include <string>
#include <vector>

// Simple processing framework!!
namespace sg2100 { namespace spf18 {

struct SampleArray {
	float *data; // Not owned
	SampleArray() : data(nullptr) {}
	SampleArray(float *data) : data(data) {}
};
struct SampleData {
	size_t channelCount;
	SampleArray *sampleArrays; // Not owned
	SampleData() = delete;
	SampleData(size_t channelCount, SampleArray * const sampleArrays) : channelCount(channelCount), sampleArrays(sampleArrays) {}
};

struct ChannelConfiguration {
	size_t channelCount;
	// May add, like, names and stuff
	ChannelConfiguration( size_t channelCount) : channelCount( channelCount ) { }
	ChannelConfiguration() : ChannelConfiguration(0) { }
};

class Event {
protected:
	Event() : offset(0) { }
	Event(ptrdiff_t offset) : offset(offset) { }
public:
	enum class Type {
		NONE,
		/**
		 * Indicates the desired channel configuration of the link on which it is sent/received.
		 * Actual channel configuration pased to processSamples may differ.
		 */
		CHANNEL_CONFIG,
		/**
		 * MQTT-like events that consist of a string key and value.
		 * Keys should be 'globally' (effectively) unique, and should be treated as broadcasts.
		 */
		MQTT,
		MIDI,
	};

	/**
	 * Offset, in samples,
	 * from the time at which the event is received, to the time at which it should be effective.
	 * May be ignored for simplicity.
	 * Negative values indicate retroactive changes,
	 * which a processor may do its best to apply.
	 */
	const ptrdiff_t offset;
	virtual Type getType() const { return Type::NONE; }
	virtual const ChannelConfiguration &getChannelConfig() const;
	virtual const std::vector<std::string> &getArgs() const;
	virtual std::string describe() const;
};

using EventPtr = std::shared_ptr<Event>;
using EventList = std::vector<EventPtr>;

const char *eventTypeName(const Event::Type &eventType);

/**
 * Indicate [desired] channel configuration on a given bus.
 */
class ChannelConfigurationEvent : public Event {
public:
	ChannelConfiguration config;
	ChannelConfigurationEvent(const ChannelConfiguration &config) : config(config) {}
	ChannelConfigurationEvent(ChannelConfiguration &&config) : config(std::move(config)) {}
	virtual Type getType() const override { return Type::CHANNEL_CONFIG; }
	virtual const ChannelConfiguration &getChannelConfig() const override { return this->config; }
};

class MQTTEvent : public Event {
public:
	std::vector<std::string> args;
	MQTTEvent(const std::vector<std::string> &args) : args(args) {}
	MQTTEvent(std::vector<std::string> &&args) : args(std::move(args)) {}
	virtual Type getType() const override { return Type::MQTT; }
	virtual const std::vector<std::string> &getArgs() const override { return this->args; }
};

/** Base processor class, which does nothing, and outputs no channels */
class Processor {
public:
	/**
	 * Process events.
	 * ChannelConfiguration events may indicate structure of later input SampleData.
	 * To influence channel configuration, emit a ChannelConfiguration event.
	 * A sensible default behavior for most processors that are not explitly pipes or filters
	 * is to 'absorb' events.  Processors that serve as event filters, on the other hand,
	 * should generally pass all events through.
	 */
	virtual void processEvents(const EventList &inEvents, EventList &outEvents) { }
	virtual void processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) { }

	/**
	 * Return true if this chain is [currently] a no-op for event-processing purposes,
	 * meaning any input events would be passed straight through as output events.
	 *
	 * Note that some processors may enable/disable themselves based on events,
	 * in which case isEventNoOp should return false!
	 */
	virtual bool isEventNoOp() const { return false; }
	/**
	 * Return true if this chain is [currently] a no-op for sample-processing purposes,
	 * meaning it would just pass input samples to its output.
	 */
	virtual bool isSampleNoOp() const { return false; }

};

using ProcessorPtr = std::unique_ptr<Processor>;

}}


#endif
