#include <iostream>

#ifdef _WIN32
#include <io.h>
#include <fcntl.h>
#endif

class SGTATool {
public:
	SGTATool() {
		std::cout << "Constructing SGTATool\n";
	}
	void process(char *data, size_t size) {
		std::cout << "Read " << size << " bytes\n";
	}
};

int main(int argc, const char **argv) {
	SGTATool t;
	
	std::cout << "Hello from sgtatool.cpp\n";

#ifdef _WIN32
	_setmode(_fileno(stdin), _O_BINARY);
#endif
	
	std::istream &inputStream = std::cin;

	const std::streamsize bufSize = 65536;
	char inBuf[bufSize];
	std::streamsize read;
	
	int c;
	while( (c = inputStream.get()) != -1 ) {
		inBuf[0] = c;
		read = inputStream.readsome(inBuf + 1, bufSize - 1);
		t.process(inBuf, read+1);
	}
}
