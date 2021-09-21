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

std::ostream &printWords(std::ostream &ostream, const std::vector<std::string> words) {
	bool first = true;
	for( auto a : words ) {
		if( first ) {
			first = false;
		} else {
			ostream << " ";
		}
		ostream << a;
	}
	return ostream;
}

void processInputStreamEvents(const std::vector<SGTAInputEvent> &events) {
	for( const auto &e : events ) {
		switch( e.type ) {
		case SGTAInputEvent::Type::SGTA_ECHO:
			printWords(std::cout, e.args) << "\n";
			break;
		case SGTAInputEvent::Type::PARSE_ERROR:
			printWords(std::cerr << "Parse error: ", e.args) << "\n";
			break;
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
