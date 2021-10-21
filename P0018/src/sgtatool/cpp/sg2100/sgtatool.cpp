#include <fstream>
#include <iostream>
#include <vector>
#include <cassert>
#include <memory>
#include <sg2100/log.hpp>
#include <sg2100/sgtatool/inputprocessor.hpp>
#include <sg2100/sgtatool/numformat.hpp>
#include <sg2100/stringview.hpp>
#include <sg2100/util/parsefloat.hpp>
#include <sg2100/util/ssprintf.hpp>
#include <sg2100/spf18.hpp>
#include <sg2100/spf18/builtins/chain.hpp>
#include <sg2100/spf18/builtins/wavetable.hpp>
#include <sg2100/spf18/util.hpp>
#include <sg2100/util/exchange.hpp>
#include <sg2100/util/stringutil.hpp>

#ifdef _WIN32
extern "C" {
#include <io.h>
#include <fcntl.h>
#include <winsock.h>
}
#else
extern "C" {
#include <arpa/inet.h>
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
			ostream << sg2100::util::ssprintf("%zu", processedSampleCount);
		} else {
			ostream << a;
		}
	}
	return ostream;
}
 
// TODO: Remove this stuff, replace with a Chain or at least use SampleArrayBuffer.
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
		enum class AuEncoding : uint32_t {
			G711ULAW8 = 1,
			INT8 = 2,
			INT16_LINEAR = 3,
			INT24_LINEAR = 4,
			INT32_LINEAR = 5,
			FLOAT32 = 6,
			FLOAT64 = 7,
		};

		static const uint32_t AU_MAGIC_NUMBER = 0x2e736e64;
		static const uint32_t AU_HEADER_ELEMENT_COUNT = 6;
		static const uint32_t AU_HEADER_SIZE = AU_HEADER_ELEMENT_COUNT * 4;

		class AuOutput : public sg2100::spf18::Processor {
			using EventList = sg2100::spf18::EventList;
			using SampleData = sg2100::spf18::SampleData;
			using ChannelConfiguration = sg2100::spf18::ChannelConfiguration;

			std::ostream &ostream;
			AuEncoding encoding;
			bool headerWritten = false;
			float sampleRate;
			size_t channelCount;
		public:
			AuOutput(std::ostream &ostream, AuEncoding encoding) : ostream(ostream), encoding(encoding) {}
			void writeHeader();
			void ensureHeaderWritten(float sampleRate, size_t channelCount);
			virtual void processEvents(const EventList &inEvents, EventList &outEvents) override;
			virtual void processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) override;
		};

		class SGTAOutput : public sg2100::spf18::Processor {
			using EventList = sg2100::spf18::EventList;
			using SampleData = sg2100::spf18::SampleData;
			using ChannelConfiguration = sg2100::spf18::ChannelConfiguration;

			std::ostream &ostream;
			bool headerWritten = false;
			float currentSampleRate = std::numeric_limits<float>::signaling_NaN();
			size_t currentChannelCount = (size_t)-1; // Meaning 'not yet determined'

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
			EventList pendingPostOutputEvents; // Ignored unless you want to cerr << traces
			ChannelConfiguration outputChannelConfig;
			void processPendingInputEvents();
			void processPendingOutputEvents();
			void processPendingPostOutputEvents();
			void processPendingEvents();
		public:
			std::shared_ptr<sg2100::spf18::Processor> processor;
			std::shared_ptr<sg2100::spf18::Processor> outputter;
			void processInputStreamEvents(const std::vector<SGTAInputEvent> &events);
		};
	}
}

using EventList = sg2100::spf18::EventList;
using ChannelConfiguration = sg2100::spf18::ChannelConfiguration;
using ChannelConfigurationEvent = sg2100::spf18::ChannelConfigurationEvent;

void sg2100::sgtatool::AuOutput::writeHeader() {
	uint32_t headerBuf[] = {
		AU_MAGIC_NUMBER, AU_HEADER_SIZE, 0xFFFFFFFF,
		(uint32_t)AuEncoding::FLOAT32, (uint32_t)this->sampleRate, (uint32_t)this->channelCount
	};
	for(unsigned int i = 0; i < AU_HEADER_ELEMENT_COUNT; ++i) {
		headerBuf[i] = htonl(headerBuf[i]);
	}
	this->ostream.write((char *)headerBuf, AU_HEADER_SIZE);
}

void sg2100::sgtatool::AuOutput::ensureHeaderWritten(float sampleRate, size_t channelCount) {
	if(!this->headerWritten) {
		this->sampleRate = sampleRate;
		this->channelCount = channelCount;
		this->writeHeader();
		this->headerWritten = true;
	}
}

void sg2100::sgtatool::AuOutput::processEvents(const EventList &inEvents, EventList &outEvents) { }

void sg2100::sgtatool::AuOutput::processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) {
	this->ensureHeaderWritten(sampleRate, inSamples.channelCount);
	for( size_t s=0; s<sampleCount; ++s ) {
		for( size_t c=0; c<this->channelCount; ++c ) {
			float v = c >= inSamples.channelCount ? 0 : inSamples.sampleArrays[c].data[s];
			assert(this->encoding == AuEncoding::FLOAT32);
			int *i = (int *)&v;
			i[0] = htonl(i[0]);
			this->ostream.write((const char *)i, 4);
		}
	}
}

void sg2100::sgtatool::SGTAOutput::ensureHeaderWritten() {
	if( !this->headerWritten ) {
		this->ostream << "#SGTA/1.0\n";
		this->headerWritten = true;
	}
}

void sg2100::sgtatool::SGTAOutput::processEvents( const EventList &inEvents, EventList &outEvents ) {
	using EventType = sg2100::spf18::Event::Type;
	for( const auto &evt : inEvents ) {
		SG_TRACE("SGTAOutput::processEvents", "Handling %s", evt->describe().c_str());
		switch( evt->getType() ) {
		case EventType::CHANNEL_CONFIG:
			// Don't care!  We'll deal with it when we get the sample data.
			break;
		case EventType::MQTT:
			this->ensureHeaderWritten();
			this->ostream << "event/mqtt";
			for( const auto &arg : evt->getArgs() ) this->ostream << " " << arg;
			this->ostream << "\n";
			break;
		}
	}
}

struct Formatted {
	static const size_t bufsize = 64;
	char buffer[bufsize];
	Formatted(size_t v) {
		sg2100::sgtatool::sgtaFormat(v, buffer, bufsize);
	}
	Formatted(float v) {
		sg2100::sgtatool::sgtaFormat(v, buffer, bufsize);
	}
	operator const char *() {
		return this->buffer;
	}
};

void sg2100::sgtatool::SGTAOutput::processSamples(size_t sampleCount, float sampleRate, const SampleData &inSamples, SampleData &outSamples, EventList &outEvents) {
	this->ensureHeaderWritten();

	if( sampleCount > 0 ) {
		if( this->currentSampleRate != sampleRate ) {
			this->ostream << "sample-rate " << Formatted(sampleRate) << "\n";
			this->currentSampleRate = sampleRate;
		}
		if( this->currentChannelCount != inSamples.channelCount ) {
			this->ostream << "channel-count " << Formatted(inSamples.channelCount) << "\n";
			this->currentChannelCount = inSamples.channelCount;
		}
		if( inSamples.channelCount > 0 ) {
			this->ostream << "sample-data";
			for( size_t t=0; t<sampleCount; ++t ) {
				for( size_t c=0; c<inSamples.channelCount; ++c ) {
					this->ostream << " " << Formatted(inSamples.sampleArrays[c].data[t]);
				}
			}
			this->ostream << "\n";
		} else {
			this->ostream << "sample-data/none " << Formatted(sampleCount) << "\n";
		}
	}
}

void sg2100::sgtatool::SGTATool::processPendingInputEvents() {
	SG_TRACE("SGTATool::processPendingEvents", "Giving processor a chance to indicate its desired output channel configuration...");
	// Give processor a chance to indicate its desired output channel configuration
	this->processor->processEvents(this->pendingInputEvents, this->pendingOutputEvents);
	SG_TRACE("SGTATool::processPendingEvents", "Clearing pendingInputEvents, now that they've been processed.");
	this->pendingInputEvents.clear();
	SG_TRACE("SGTATool::processPendingEvents",
		"Deriving channel configuration from the %zu output events collected so far (current channel count=%zu)...",
		this->pendingOutputEvents.size(),
		this->outputChannelConfig.channelCount);
	sg2100::spf18::channelConfigurationFromEvents(this->pendingOutputEvents, this->outputChannelConfig);
	SG_TRACE("SGTATool::processPendingEvents",
		"After deriving output channel configuration, it looks like we'll need %zu output channels",
		this->outputChannelConfig.channelCount);
}

void sg2100::sgtatool::SGTATool::processPendingOutputEvents() {
	outputter->processEvents(this->pendingOutputEvents, this->pendingPostOutputEvents);
	this->pendingOutputEvents.clear();
}

void sg2100::sgtatool::SGTATool::processPendingPostOutputEvents() {
	this->pendingPostOutputEvents.clear();
}

void sg2100::sgtatool::SGTATool::processPendingEvents() {
	this->processPendingInputEvents();
	this->processPendingOutputEvents();
	this->processPendingPostOutputEvents();
}

void sg2100::sgtatool::SGTATool::processInputStreamEvents(
	const std::vector<SGTAInputEvent> &events
) {
	for( const auto &e : events ) {
		if( e.type != SGTAInputEvent::Type::TRACE ) {
			SG_TRACE("processInputStreamEvents", "Handling %s", e.describe().c_str());
		}
		switch( e.type ) {
		case SGTAInputEvent::Type::FLUSH:
			this->processPendingEvents();
			break;
		case SGTAInputEvent::Type::MQTT:
			SG_TRACE("processInputStreamEvents", "Adding %s to pendingInputEvents", e.describe().c_str());
			this->pendingInputEvents.emplace_back(new sg2100::spf18::MQTTEvent(std::move(e.args)));
			break;
		case SGTAInputEvent::Type::PARSE_ERROR:
			printWords(std::cerr << "Parse error: ", e.args) << "\n";
			break;
		case SGTAInputEvent::Type::SAMPLE_DATA:
		{
			// TODO: Only actually need to do this when configuration changes
			SG_TRACE("processInputStreamEvents", "Adding channel config");
			this->pendingInputEvents.emplace_back(new ChannelConfigurationEvent(ChannelConfiguration(e.channelCount)));

			this->processPendingInputEvents();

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
			this->processPendingOutputEvents();
			outputter->processSamples(
				e.sampleCount, e.sampleRate, outputSamples,
				// We'll just trust the outputter not to mess with outputSample or outputEvents.
				postOutputSamples, postOutputEvents
			);
			this->processPendingPostOutputEvents();
			processedSampleCount += e.sampleCount;
			break;
		}
		case SGTAInputEvent::Type::SGTA_ECHO:
			printWords(std::cout, e.args) << "\n";
			break;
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

std::shared_ptr<sg2100::spf18::builtins::SimpleWavetable> sawWavetable;

std::shared_ptr<sg2100::spf18::builtins::SimpleWavetable> getSawWavetable() {
	if(sawWavetable.get() == nullptr) {
		std::vector<float> data(100);
		SG_TRACE("getSawWavetable", "Initializing sawtooth data...");
		sg2100::spf18::builtins::initSawtooth(data.data(), data.size());
		std::string debug("Sawtooth data:");
		for( size_t i=0; i<data.size(); ++i ) {
			debug += sg2100::util::ssprintf(" %f", data[i]);
		}
		SG_TRACE("getSawWavetable", "%s", debug.c_str());
		sawWavetable.reset(new sg2100::spf18::builtins::SimpleWavetable(std::move(data)));
	}
	return sawWavetable;
}

using SSL = sg2100::SourceLocation<std::string>;
using SVSL = sg2100::SourceLocation<sg2100::StringView>;

std::unique_ptr<sg2100::spf18::Processor> parseProcessorArg(const char *arg, const SVSL &sourceLoc) {
	if( const char *hzStr = sg2100::util::startsWith(arg, "saw:") ) {
		double hz = sg2100::util::parseFloat(hzStr, SVSL(sourceLoc.filename, sourceLoc.lineNumber, sourceLoc.columnNumber+(hzStr - arg)));
		sg2100::spf18::builtins::SimpleWavetableSynth *wt = new sg2100::spf18::builtins::SimpleWavetableSynth();
		wt->frequency = (float)hz;
		wt->wavetable = getSawWavetable();
		return std::unique_ptr<sg2100::spf18::Processor>(wt);
	}
	return std::unique_ptr<sg2100::spf18::Processor>(nullptr);
}

/** A unique pointer that might not actually own the pointed-to thing. */
template<class T>
class PointerOfSorts {
	T *rawPointer;
	const bool owned;
public:
	PointerOfSorts(T *v, bool owned) : rawPointer(v), owned(owned) { }
	PointerOfSorts(const PointerOfSorts<T> &v) = delete;
	PointerOfSorts(PointerOfSorts<T> &&v) : rawPointer(sg2100::util::exchange(v.rawPointer, nullptr)), owned(v.owned) { }
	T &operator*() const { return &this->rawPointer; }
	T *operator->() const { return this->rawPointer; }
	~PointerOfSorts() {
		SG_TRACE("PointerOfSorts>", "destructor; %s", owned ? "owned" : "not owned");
		if( owned && rawPointer != nullptr ) {
			delete rawPointer;
			rawPointer = nullptr;
		}
	}
};

PointerOfSorts<std::istream> openInputStream(const char *filename) {
	if( filename == nullptr || strcmp(filename,"-") == 0 ) {
		SG_TRACE("sgtatool", "Using standard input as input", filename);
		return PointerOfSorts<std::istream>(&std::cin, false);
	} else {
		SG_TRACE("sgtatool", "Opening '%s' for input", filename);
		return PointerOfSorts<std::istream>(new std::ifstream(filename, std::ios_base::in | std::ios_base::binary), true);
	}
}

int main(int argc, const char **argv) {
	std::string logPrefix = "# ${logLevelName} ";
	
	InputProcessor sproc;
	sg2100::sgtatool::SGTATool tool;
	std::vector<std::unique_ptr<sg2100::spf18::Processor>> processors;

	const char *selfName = argv[0];
	const char *argArg;
	const char *inputFile = nullptr;

	std::vector<std::pair<SSL,std::string>> processorStrings;

	enum class FileFormat {
		SGTA,
		AU
	};
	FileFormat outputFormat = FileFormat::SGTA;

	for( int i=1; i<argc; ++i ) {
		if( (argArg = sg2100::util::startsWith(argv[i], "--log-prefix=")) != nullptr ) {
			logPrefix = std::string(argArg, strlen(argArg));
		} else if( strcmp(argv[i], "--debug") == 0 ) {
			sg2100::log::logLevel = sg2100::log::LL_DEBUG;
		} else if( strcmp(argv[i], "--trace") == 0 ) {
			sg2100::log::logLevel = sg2100::log::LL_TRACE;
		} else if( strcmp(argv[i], "--verbose") == 0 ) {
			sg2100::log::logLevel = sg2100::log::LL_INFO;
		} else if( (argArg = sg2100::util::startsWith(argv[i], "--output-format=")) != nullptr ) {
			if( strcmp(argArg, "au") == 0 ) {
				outputFormat = FileFormat::AU;
			} else if( strcmp(argArg, "sgta") == 0 ) {
				outputFormat = FileFormat::SGTA;
			} else {
				std::cerr << selfName << ": Unrecognized output format: " << argArg << "\n";
				return 1;
			}
		} else if( strcmp(argv[i], "--processor") == 0 ) {
			++i;
			if( argc <= i ) {
				std::cerr << selfName << ": Error: --processor requires another argument\n";
				return 1;
			}
			processorStrings.emplace_back(SSL(sg2100::util::ssprintf("Argument %i", i), 1, 1), argv[i]);
		} else if( (argArg = sg2100::util::startsWith(argv[i], "--processor=")) != nullptr ) {
			processorStrings.emplace_back(SSL(sg2100::util::ssprintf("Argument %i", i), 1, 1+(int)(argArg-argv[i])), argArg);
		} else if( argv[i][0] != '-' || argv[i][1] == '\0' ) {
			if( inputFile == nullptr ) {
				inputFile = argv[i];
			} else {
				std::cerr << selfName << ": Error: More than one input file specified\n";
				return 1;
			}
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

	for( const auto &ps : processorStrings ) {
		processors.push_back(parseProcessorArg(ps.second.c_str(), SVSL(ps.first.filename, ps.first.lineNumber, ps.first.columnNumber)));
	}

	if( inputFile == nullptr ) inputFile = "-";
	
	PointerOfSorts<std::istream> inputStream = openInputStream(inputFile);

	// TODO: Allow others to be specified!
	tool.processor.reset(new sg2100::spf18::builtins::Chain(std::move(processors)));

	// TODO: Depend on output format and destination
	// And maybe outputter can just be 'another thing in the processor chain'
	switch( outputFormat ) {
	case FileFormat::SGTA:
		tool.outputter.reset(new sg2100::sgtatool::SGTAOutput(std::cout));
		break;
	case FileFormat::AU:
		tool.outputter.reset(new sg2100::sgtatool::AuOutput(std::cout, sg2100::sgtatool::AuEncoding::FLOAT32));
		break;
	default:
		std::cerr << selfName << ": Error: Bad output format!\n";
		return 1;
	}

	const std::streamsize bufSize = 128; //65536;
	char inBuf[bufSize];
	std::streamsize read;
	size_t bytesProcessed = 0;
	
	bool timeToQuit = false;
	
	while( !timeToQuit ) {
		int c = inputStream->get();
		if( c != -1 && !sproc.isDone() ) {
			inBuf[0] = c;
			SG_TRACE("sgtatool", "Seems we might be able to read some data");
			read = inputStream->readsome(inBuf + 1, bufSize - 1);
			SG_TRACE("sgtatool", "Read %d additional bytes after the wait-ey one", read);
			assert(read >= 0);
			assert((size_t)read == read); // VS 2017 giving us trouble
			sproc.process(inBuf, (size_t)read+1);
			bytesProcessed += (size_t)read+1;
		} else {
			sproc.end();
			timeToQuit = true;
		}
		tool.processInputStreamEvents(sproc.takeEvents());
	}
	
	SG_DEBUG("sgtatool", "Done processing stream (%zu bytes).  Have a great day.", bytesProcessed);
	return 0;
}
