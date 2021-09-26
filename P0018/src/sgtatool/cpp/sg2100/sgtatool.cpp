#include <iostream>
#include <vector>
#include <cassert>
#include <string_view>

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
		if( a == "$processed-sample-count" ) {
			ostream << sg2100::sgtatool::ssprintf("%zu", processedSampleCount);
		} else {
			ostream << a;
		}
	}
	return ostream;
}

#include <sg2100/spf18.hpp>

sg2100::spf18::Processor *processor = new sg2100::spf18::Processor();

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


void processInputStreamEvents(const std::vector<SGTAInputEvent> &events) {
	for( const auto &e : events ) {
		debog() << "processInputStreamEvents(): Handling " << e.describe() << "\n";
		switch( e.type ) {
		case SGTAInputEvent::Type::SGTA_ECHO:
			printWords(std::cout, e.args) << "\n";
			break;
		case SGTAInputEvent::Type::PARSE_ERROR:
			printWords(std::cerr << "Parse error: ", e.args) << "\n";
			break;
		case SGTAInputEvent::Type::SAMPLE_DATA:
		{
			sg2100::spf18::SampleData inputSamples(e.channelCount, makeSampleArrays(inputSampleBuffer, e.channelCount, e.sampleCount).data());

			// Deinterleave
			for( size_t s=0, x=0; s<e.sampleCount; ++s ) {
				for( size_t c=0; c<e.channelCount; ++c, ++x ) {
					inputSamples.sampleArrays[c].data[s] = e.sampleData[x];
				}
			}

			std::vector<sg2100::spf18::Event> outputEvents;
			size_t outputChannelCount = 2; // TODO: Ask the processor
			sg2100::spf18::SampleData outputSamples(outputChannelCount, makeSampleArrays(outputSampleBuffer, outputChannelCount, e.sampleCount).data());
			processor->processSamples(e.sampleCount, e.sampleRate, inputSamples, outputSamples, outputEvents);
			processedSampleCount += e.sampleCount;
			// Output output samples?
		}
		default:
			debog() << ssprintf("Emitted event of unknown type %d\n", e.type);
		}
	}
}

int main(int argc, const char **argv) {
	InputProcessor sproc;

	const char *selfName = argv[0];

	for( int i=1; i<argc; ++i ) {
		std::cerr << selfName << ": Unrecognized argument: " << argv[i] << "\n";
		return 1;
	}

	debog() << "Hello from sgtatool.cpp\n";

#ifdef _WIN32
	_setmode(_fileno(stdin), _O_BINARY);
	_setmode(_fileno(stdout), _O_BINARY);
#endif
	
	std::istream &inputStream = std::cin;

	const std::streamsize bufSize = 128; //65536;
	char inBuf[bufSize];
	std::streamsize read;
	
	int c;
	while( !sproc.isDone() && (c = inputStream.get()) != -1 ) {
		inBuf[0] = c;
		debog() << "Seems we might be able to read some data\n";
		read = inputStream.readsome(inBuf + 1, bufSize - 1);
		debog() << "Read " << read << " additional bytes after the wait-ey one\n";
		sproc.process(inBuf, read+1);
		processInputStreamEvents(sproc.takeEvents());
	}
	sproc.end();
	processInputStreamEvents(sproc.takeEvents());

	debog() << "Done processing stream.  Have a great day.\n";
	return 0;
}
