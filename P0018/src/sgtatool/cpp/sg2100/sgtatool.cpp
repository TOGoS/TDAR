#include <iostream>
#include <vector>
#include <cassert>
#include <string_view>

#include <sg2100/log.hpp>
#include <sg2100/sgtatool/inputprocessor.hpp>
#include <sg2100/sgtatool/parsefloat.hpp>
#include <sg2100/sgtatool/ssprintf.hpp>
#include <sg2100/spf18.hpp>
#include <sg2100/spf18/builtins/smoother.hpp>


#ifdef _WIN32
extern "C" {
#include <io.h>
#include <fcntl.h>
}
#endif

using InputProcessor = sg2100::sgtatool::InputProcessor;
using SGTAInputEvent = sg2100::sgtatool::InputProcessor::Event;

size_t processedSampleCount = 0;

std::ostream &printWords(std::ostream &ostream, const std::vector<std::string> words) {
	bool first = true;
	for( auto a : words ) {
		if( first ) {
			first = false;
		} else {
			ostream << " ";
		}
		if( a == "${processed-sample-count}" ) {
			ostream << sg2100::sgtatool::ssprintf("%zu", processedSampleCount);
		} else {
			ostream << a;
		}
	}
	return ostream;
}

#include <sg2100/spf18.hpp>
 
std::vector<float> inputSampleBuffer;
std::vector<float> outputSampleBuffer;
std::vector<sg2100::spf18::SampleArray> makeSampleArrays(std::vector<float> &buffer, size_t channelCount, size_t length) {
	buffer.reserve(channelCount * length);
	std::vector<sg2100::spf18::SampleArray> sampleArrays;
	for( size_t c=0; c<channelCount; ++c ) {
		sampleArrays.emplace_back(buffer.data() + c * length);
	}
	return sampleArrays;
}

namespace sg2100 {
	namespace sgtatool {
		// TODO: Don't allocate strings for each thing,
		// and don't use functions that depend on locale
		std::string sgtaFormat(float v);
		std::string sgtaFormat(size_t v);

		class SGTAOutput : public sg2100::spf18::Processor {
			using EventList = sg2100::spf18::EventList;
			using SampleData = sg2100::spf18::SampleData;
			using ChannelConfiguration = sg2100::spf18::ChannelConfiguration;

			std::ostream &ostream;
			bool headerWritten = false;
			float currentSampleRate = std::numeric_limits<float>::signaling_NaN();
			size_t currentChannelCount = 0;

		public:
			SGTAOutput(std::ostream &ostream) : ostream(ostream) {}
			void ensureHeaderWritten();
			virtual void processEvents(const EventList &inEvents, EventList &outEvents) override;
			virtual void processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents ) override;
		};

		class SGTATool {
			using EventList = sg2100::spf18::EventList;
			using ChannelConfiguration = sg2100::spf18::ChannelConfiguration;
			EventList pendingInputEvents;
			EventList pendingOutputEvents;
			ChannelConfiguration outputChannelConfig;
			void processPendingEvents();
		public:
			std::shared_ptr<sg2100::spf18::Processor> processor;
			std::shared_ptr<sg2100::spf18::Processor> outputter;
			void processInputStreamEvents(const std::vector<SGTAInputEvent> &events);
		};
	}
}

std::string sg2100::sgtatool::sgtaFormat( float v ) {
	if( (int)v == v ) {
		// Anything that can be represented as an integer,
		// represent as an integer!
		return ssprintf( "%d", (int)v );
	} else {
		return ssprintf( "%f", v );
	}
}
std::string sg2100::sgtatool::sgtaFormat( size_t v ) {
	return ssprintf( "%zu", v );
}


using EventList = sg2100::spf18::EventList;
using ChannelConfiguration = sg2100::spf18::ChannelConfiguration;
using ChannelConfigurationEvent = sg2100::spf18::ChannelConfigurationEvent;

void sg2100::sgtatool::SGTAOutput::ensureHeaderWritten() {
	if( !this->headerWritten ) {
		this->ostream << "#SGTA/1.0\n";
		this->headerWritten = true;
	}
}

void sg2100::sgtatool::SGTAOutput::processEvents( const EventList &inEvents, EventList &outEvents ) {
	using EventType = sg2100::spf18::Event::Type;
	for( const auto &evt : inEvents ) {
		switch( evt->getType() ) {
		case EventType::CHANNEL_CONFIG:
			this->currentChannelCount = evt->getChannelConfig().channelCount;
			break;
		}
	}
}

void sg2100::sgtatool::SGTAOutput::processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) {
	this->ensureHeaderWritten();

	if( sampleCount > 0 ) {
		if( this->currentSampleRate != sampleRate ) {
			this->ostream << "sample-rate " << sgtaFormat(sampleRate) << "\n";
			this->currentSampleRate = sampleRate;
		}
		if( this->currentChannelCount != inSamples.channelCount ) {
			this->ostream << "channel-count " << sgtaFormat(inSamples.channelCount) << "\n";
			this->currentChannelCount = inSamples.channelCount;
		}
		if( inSamples.channelCount > 0 ) {
			this->ostream << "sample-data";
			for( size_t t=0; t<sampleCount; ++t ) {
				for( size_t c=0; c<inSamples.channelCount; ++c ) {
					this->ostream << " " << sgtaFormat(inSamples.sampleArrays[c].data[t]);
				}
			}
			this->ostream << "\n";
		} else {
			this->ostream << "sample-data/none " << sgtaFormat(sampleCount) << "\n";
		}
	}
}

void channelConfigurationFromEvents(const EventList &events, ChannelConfiguration &channelConfig) {
	using EventType = sg2100::spf18::Event::Type;
	SG_TRACE("channelConfigurationFromEvents", "iterating over events to find channel configuration...");
	for( const auto &evt : events ) {
		SG_TRACE("channelConfigurationFromEvents", "evt->getType()...");
		if( evt.get() == nullptr ) {
			SG_DEBUG("channelConfigurationFromEvents", "Oh no, event pointer was null :(");
		}
		switch( evt->getType() ) {
		case EventType::CHANNEL_CONFIG:
			//channelConfig = evt->getChannelConfig();
			break;
		}
	}
	SG_TRACE("channelConfigurationFromEvents", "done iterating");
}

void sg2100::sgtatool::SGTATool::processInputStreamEvents(
	const std::vector<SGTAInputEvent> &events
) {
	for( const auto &e : events ) {
		SG_TRACE("processInputStreamEvents", "Handling %s", e.describe().c_str());
		switch( e.type ) {
		case SGTAInputEvent::Type::SGTA_ECHO:
			printWords(std::cout, e.args) << "\n";
			break;
		case SGTAInputEvent::Type::PARSE_ERROR:
			printWords(std::cerr << "Parse error: ", e.args) << "\n";
			break;
		case SGTAInputEvent::Type::SAMPLE_DATA:
		{
			// TODO: Only actually need to do this when configuration changes
			SG_TRACE("processInputStreamEvents", "Adding channel config");
			this->pendingInputEvents.emplace_back(new ChannelConfigurationEvent(ChannelConfiguration(e.channelCount)));

			SG_TRACE("processInputStreamEvents", "Giving processor a chance to indicate its desired output channel configuration...");
			// Give processor a chance to indicate its desired output channel configuration
			this->processor->processEvents(this->pendingInputEvents, this->pendingOutputEvents);
			SG_TRACE("processInputStreamEvents", "Clearing pendingInputEvents, now that they've been processed.");
			this->pendingInputEvents.clear();
			SG_TRACE("processInputStreamEvents", "Deriving channel configuration from output events collected so far...");
			channelConfigurationFromEvents(this->pendingOutputEvents, this->outputChannelConfig);

			// Set up input and output arrays

			SG_TRACE("processInputStreamEvents", "Setting up input sample arrays; %zu channels, %zu samples each...", e.channelCount, e.sampleCount);
			std::vector<sg2100::spf18::SampleArray> inputSampleArrays = makeSampleArrays(inputSampleBuffer, e.channelCount, e.sampleCount);
			sg2100::spf18::SampleData inputSamples(e.channelCount, inputSampleArrays.data());
			// Deinterleave
			for( size_t s=0, x=0; s<e.sampleCount; ++s ) {
				for( size_t c=0; c<e.channelCount; ++c, ++x ) {
					inputSamples.sampleArrays[c].data[s] = e.sampleData[x];
				}
			}

			SG_TRACE("processInputStreamEvents", "Setting up output sample arrays; %zu channels, %zu samples each...", outputChannelConfig.channelCount, e.sampleCount);
			std::vector<sg2100::spf18::SampleArray> outputSampleArrays = makeSampleArrays(outputSampleBuffer, outputChannelConfig.channelCount, e.sampleCount);
			sg2100::spf18::SampleData outputSamples(outputChannelConfig.channelCount, outputSampleArrays.data());

			// Dummy outputs to pass to the outputter:
			EventList postOutputEvents(0);
			sg2100::spf18::SampleData postOutputSamples(0, nullptr);

			SG_TRACE("processInputStreamEvents", "Processing samples...");
			processor->processSamples(e.sampleCount, e.sampleRate, inputSamples, outputSamples, this->pendingOutputEvents);

			SG_TRACE("processInputStreamEvents", "Outputting samples...");
			// What if we want to resample, huh, how do you represent *that*?
			outputter->processEvents(this->pendingOutputEvents, postOutputEvents);
			outputter->processSamples(
				e.sampleCount, e.sampleRate, outputSamples,
				// We'll just trust the outputter not to mess with outputSample or outputEvents.
				postOutputSamples, postOutputEvents
			);
			processedSampleCount += e.sampleCount;
			break;
		}
		case SGTAInputEvent::Type::TRACE:
			sg2100::log::log(sg2100::log::LL_TRACE, "processInputStreamEvents", e.args[0]);
			break;
		case SGTAInputEvent::Type::DEBUG_INFO:
			sg2100::log::log(sg2100::log::LL_DEBUG, "processInputStreamEvents", e.args[0]);
			break;
		case SGTAInputEvent::Type::WARNING:
			sg2100::log::log(sg2100::log::LL_WARN, "processInputStreamEvents", e.args[0]);
			break;
		default:
			SG_DEBUG("processInputStreamEvents", "Emitted event of unknown type %d", e.type);
		}
	}
}

#include <cstdlib> // std::rand

const char *stringStartsWith(const char *str, const char *prefix) {
	size_t prefixLength = strlen(prefix);
	if( strncmp(str, prefix, prefixLength) == 0 ) {
		return str + prefixLength;
	} else {
		return nullptr;
	}
}

int main(int argc, const char **argv) {
	std::string logPrefix = "# ${logLevelName} ";
	
	InputProcessor sproc;
	sg2100::sgtatool::SGTATool tool;

	const char *selfName = argv[0];
	const char *argArg;

	for( int i=1; i<argc; ++i ) {
		if( (argArg = stringStartsWith(argv[i], "--log-prefix=")) != nullptr ) {
			logPrefix = std::string(argArg, strlen(argArg));
		} else if( strcmp(argv[i], "--debug") == 0 ) {
			sg2100::log::logLevel = sg2100::log::LL_DEBUG;
		} else if( strcmp(argv[i], "--trace") == 0 ) {
			sg2100::log::logLevel = sg2100::log::LL_TRACE;
		} else if( strcmp(argv[i], "--verbose") == 0 ) {
			sg2100::log::logLevel = sg2100::log::LL_INFO;
		} else {
			std::cerr << selfName << ": Unrecognized argument: " << argv[i] << "\n";
			return 1;
		}
	}

	sg2100::log::defaultLogger = new sg2100::log::StreamLogger(std::cerr, logPrefix);

	SG_DEBUG("sgtatool", "Hello from sgtatool.cpp");

#ifdef _WIN32
	_setmode(_fileno(stdin), _O_BINARY);
	_setmode(_fileno(stdout), _O_BINARY);
#endif
	
	std::istream &inputStream = std::cin;

	// TODO: Allow others to be specified!
	tool.processor.reset( new sg2100::spf18::builtins::Smoother() );

	// TODO: Depend on output format and destination
	// And maybe outputter can just be 'another thing in the chain'
	tool.outputter.reset(new sg2100::sgtatool::SGTAOutput(std::cout));

	const std::streamsize bufSize = 128; //65536;
	char inBuf[bufSize];
	std::streamsize read;
	size_t bytesProcessed = 0;
	
	bool timeToQuit = false;
	
	while( !timeToQuit ) {
		int c = inputStream.get();
		if( c != -1 && !sproc.isDone() ) {
			inBuf[0] = c;
			SG_TRACE("sgtatool", "Seems we might be able to read some data");
			read = inputStream.readsome(inBuf + 1, bufSize - 1);
			SG_TRACE("sgtatool", "Read %d additional bytes after the wait-ey one", read);
			sproc.process(inBuf, read+1);
			bytesProcessed += read+1;
		} else {
			sproc.end();
			timeToQuit = true;
		}
		tool.processInputStreamEvents(sproc.takeEvents());
	}
	
	SG_DEBUG("sgtatool", "Done processing stream (%zu bytes).  Have a great day.", bytesProcessed);
	return 0;
}
