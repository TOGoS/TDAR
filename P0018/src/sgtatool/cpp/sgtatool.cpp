#include <iostream>
#include <vector>
#include <cassert>
#include <string_view>
#include "ssprintf.hpp"

#ifdef _WIN32
extern "C" {
#include <io.h>
#include <fcntl.h>
}
#endif


namespace sg2100 { namespace sgtatool {

void crash(const std::string_view &message) {
	std::cerr << message << "\n";
	exit(1);
}

/**
 * Handles whatever byte stream is fed to it, updating its internal state
 * as it goes.
 * After data has been fed, can be queried for data that has been read.
 */
class InputProcessor {
public:
	InputProcessor() {
		std::cout << "# Constructing InputProcessor\n";
	}

	enum class State {
		MAGIC_0, // At beginning of file, ready to read magic number, if any
		AU_1,
		AU_2,
		AU_3,
		AU_4,

		FLAC_1,
		FLAC_2,
		FLAC_3,
		FLAC_4, // Definitely read
		
		SGTA_READY,   // Ready to read a line (may have already read and ignored whitespace)
		SGTA_SHARP,   // Read a '#', which is *not* in the buffer
		SGTA_COMMENT, // Reading a comment line; can ignore until next '\n'
		SGTA_TOKEN,      // Reading a token, which is being put into the buffer
		SGTA_NEXT_TOKEN, // Waiting for next token, or newline

		DONE, // Unrecoverable error or stream indicated end
	};

	// What does the next token represent?
	enum class SGTATokenState {
		COMMAND,
		CHANNEL_COUNT,
		SAMPLE_RATE,
		SAMPLE,
		SAMPLES_NONE,
		NONE_EXPECTED, // No more tokens expected
	};

protected:
	State state = State::MAGIC_0;
	
	// Data that we've read but don't yet know what to do with.
	// Meaning will depend on state.
	// Some state changes will require flushing the buffer.
	static const size_t BUFFER_CAPACITY = 64;
	
	char buffer[BUFFER_CAPACITY];
	size_t buffered = 0;
	
	size_t lineOffset = 0;
	size_t columnOffset = 0;
	size_t byteOffset = 0;

	std::string errorText;
	std::vector<float> sampleData;

	SGTATokenState sgtaTokenState;
	
	/** Append to internal buffer */
	void append(char c) {
		if( this->buffered >= BUFFER_CAPACITY ) {
			this->errored("SGTA InputProcessor buffer overflow");
			return;
		}
		this->buffer[this->buffered++] = c;
	}
	void reset() {
		this->buffered = 0;
	}
	void reset(char c) {
		this->buffer[0] = c;
		this->buffered = 1;
	}
	void startSgtaCommand() {
		this->state = State::SGTA_TOKEN;
		this->sgtaTokenState = SGTATokenState::COMMAND;
	}
	void startSgtaCommand(char c) {
		this->reset(c);
		this->startSgtaCommand();
	}
	void setState(State newState);
	void process(char c);
	void errored(std::string &&msg) {
		this->errorText += msg + "\n";
		this->state = State::DONE;
	}
	void info(std::string &&msg) {
		std::cout << "# InputProcessor: " << msg << "\n";
	}
	void invalidCharRead(char c);

	// Everything in the buffer is a token
	void sgtaTokenRead();
	// Called to mark end of arguments
	void sgtaCommandClosed();
	
public:
	void process(char *data, size_t size);
	bool isDone() { return this->state == State::DONE; }
	std::string &&takeErrorText() { return std::move(this->errorText); }
};

#define SSC(statesym) case InputProcessor::State::statesym: return #statesym;
#define NLE_WHITESPACE_CASES case ' ': case '\t': case '\r'
#define WHITESPACE_CASES case ' ': case '\t': case '\r': case '\n'
#define BUFFER_FORMAT_ARG (int)this->buffered, this->buffer
		
std::string stateName(InputProcessor::State s) {
	switch( s ) {
	SSC(MAGIC_0);
	SSC(SGTA_TOKEN);
	default: return ssprintf("%d", s);
	}
}

void InputProcessor::invalidCharRead(char c) {
	this->errored(ssprintf(
		"Invalid char '%c' read while in state %s at offset %zu (line %zu, column %zu)",
		c, stateName(this->state).c_str(), this->byteOffset, this->lineOffset, this->columnOffset
	));
}

void InputProcessor::sgtaTokenRead() {
	std::string_view token(this->buffer, this->buffered);
	switch( this->sgtaTokenState ) {
	case SGTATokenState::COMMAND:
		if( token.starts_with("#SGTA/1.") ) {
			// All is well, we are indeed processing that.
			this->sgtaTokenState = SGTATokenState::NONE_EXPECTED;
			break;
		} else if( token.starts_with("#SGTA/") ) {
			crash(ssprintf("Can't handle token: '%.*s'", (int)token.size(), token.data()));
		} else if( token.starts_with("#") ) {
			this->errored(ssprintf("Unrecognized stream directive '%.*s'", BUFFER_FORMAT_ARG));
		} else {
			this->info(ssprintf("Unrecognized command '%.*s'", BUFFER_FORMAT_ARG));
			this->sgtaTokenState = SGTATokenState::NONE_EXPECTED;
		}
		break;
	case SGTATokenState::NONE_EXPECTED:
		std::cout << "# Ignoring token: " << token << "\n";
		break;
	case SGTATokenState::CHANNEL_COUNT:
		this->errored(ssprintf("Don't actually know how to handle channel count token: %.*s", BUFFER_FORMAT_ARG));
		break;
	case SGTATokenState::SAMPLE_RATE:
		this->errored(ssprintf("Don't actually know how to handle sample rate token: %.*s", BUFFER_FORMAT_ARG));
		break;
	default:
		this->errored(ssprintf("Don't know how to handle any token in token state %d", this->sgtaTokenState));
		break;
	}
	this->state = State::SGTA_NEXT_TOKEN;
}
void InputProcessor::sgtaCommandClosed() {
	switch( this->sgtaTokenState ) {
	case SGTATokenState::NONE_EXPECTED:
		// That is perfect!
		this->state = State::SGTA_READY;
		break;
	default:
		this->errored(ssprintf("Don't know how to handle end of command in token state %d", this->sgtaTokenState));
		break;
	}
}

void InputProcessor::process(char c) {
	switch( this->state ) {
	case State::MAGIC_0:
		this->append(c);
		switch( c ) {
		case '.':
			this->state = State::AU_1;
			goto handled;
		case 'f':
			this->state = State::FLAC_1;
			goto handled;
		default:
			this->state = State::SGTA_READY;
			// Anything else, treat it as sgta
			goto sgta_ready;
		}
	case State::AU_1: // '.'
		this->append(c);
		switch( c ) {
		case 's':
			this->state = State::AU_2;
			goto handled;
		default:
			this->invalidCharRead(c);
			goto handled;
		}
	sgta_ready:
	case State::SGTA_READY:
		switch( c ) {
		WHITESPACE_CASES:
			// All no-ops!
			goto handled;
		case '#':
			this->state = State::SGTA_SHARP;
			goto handled;
		default:
			this->startSgtaCommand(c);
			goto handled;
		}
	case State::SGTA_COMMENT:
		switch( c ) {
		case '\n':
			this->state = State::SGTA_READY;
			goto handled;
		default:
			// Everything else we ignore!
			goto handled;
		}
	case State::SGTA_TOKEN:
		switch( c ) {
		NLE_WHITESPACE_CASES:
			this->sgtaTokenRead();
			goto handled;
		case '\n':
			this->sgtaTokenRead();
			this->sgtaCommandClosed();
			goto handled;
		default:
			this->append(c);
			goto handled;
		}
	case State::SGTA_NEXT_TOKEN:
		switch( c ) {
		NLE_WHITESPACE_CASES:
			// Keep lookin
			goto handled;
		case '\n':
			this->sgtaCommandClosed();
			goto handled;
		default:
			this->reset(c);
			this->state = State::SGTA_TOKEN;
			goto handled;
		}		
	case State::SGTA_SHARP:
		switch( c ) {
		NLE_WHITESPACE_CASES: case '!': case '#':
			this->state = State::SGTA_COMMENT;
			goto handled;
		case '\n':
			this->state = State::SGTA_READY;
			goto handled;
		default:
			// A stream directive!
			this->startSgtaCommand('#');
			this->append(c);
			goto handled;
		}
	case State::DONE:
		// Do nothing!!!
		goto handled;
	default:
		this->errored(std::string("Unimplemented state: ") + stateName(this->state));
	}

 handled:
	
	if( c == '\n' ) {
		++this->lineOffset;
		this->columnOffset = 0;
	} else {
		++this->columnOffset;
	}
	++this->byteOffset;
}

void InputProcessor::process(char *data, size_t size) {
	for( size_t i=0; i<size; ++i ) {
		this->process(data[i]);
	}
}

}}

int main(int argc, const char **argv) {
	sg2100::sgtatool::InputProcessor sproc;
	
	std::cout << "# Hello from sgtatool.cpp\n";

#ifdef _WIN32
	_setmode(_fileno(stdin), _O_BINARY);
#endif
	
	std::istream &inputStream = std::cin;

	const std::streamsize bufSize = 128; //65536;
	char inBuf[bufSize];
	std::streamsize read;
	
	int c;
	while( (c = inputStream.get()) != -1 && !sproc.isDone() ) {
		inBuf[0] = c;
		std::cout << "# Seems we might be able to read some data\n";
		read = inputStream.readsome(inBuf + 1, bufSize - 1);
		std::cout << "# Read " << read << " additional bytes after the wait-ey one\n";
		sproc.process(inBuf, read+1);
	}

	std::string et = sproc.takeErrorText();
	if( !et.empty() ) {
		std::cerr << "Error processing input: " << et << "\n";
		return 1;
	}

	std::cout << "# Done processing stream.  Have a great day.\n";
	return 0;
}
