#include <iostream>
#include <vector>
#include <cassert>
#include <string_view>

#include <sg2100/sgtatool/ssprintf.hpp>
#include <sg2100/sgtatool/parsefloat.hpp>
#include <sg2100/spf18.hpp>
#include <sg2100/spf18/builtins/smoother.hpp>

#ifdef _WIN32
extern "C" {
#include <io.h>
#include <fcntl.h>
}
#endif

static std::ostream &debog() {
	return std::cerr << "# ";
}

namespace sg2100 { namespace sgtatool {
		
struct SGTAInputEvent {
	enum class Type {
		NONE,
		SGTA_ECHO,
		MIDI,
		OSC,
		SAMPLE_DATA,
		PARSE_ERROR,
		MAX_INDEX // Fake!
	} type;
	
	std::vector<std::string> args;
	size_t channelCount;
	size_t duration; // in samples
	float sampleRate;
	std::vector<float> sampleData; // Must be at least channelCount * duration data
	
	SGTAInputEvent() :
		type(Type::NONE),
		channelCount(0),
		sampleRate(0) { }
	SGTAInputEvent(Type type, std::string &&arg0) : type(type) {
		this->args.push_back(std::move(arg0));
	}
	SGTAInputEvent(SGTAInputEvent &&o) :
		type(std::exchange(o.type, SGTAInputEvent::Type::NONE)),
		args(std::move(o.args)),
		channelCount(std::exchange(o.channelCount, 0)),
		sampleRate(std::exchange(o.sampleRate, 0.0f)),
		sampleData(std::move(o.sampleData)) { }
};
		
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
		debog() << "Constructing InputProcessor\n";
	}

	enum class CharState {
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
		SGTA_LINE_TOKEN, // Read rest of line as a single token
		SGTA_NEXT_TOKEN, // Waiting for next token, or newline
		SGTA_NEXT_LINE_TOKEN, // Next character starts a line token

		DONE, // Unrecoverable error or stream indicated end
	};

	// What does the next token represent?
	enum class SGTATokenState {
		COMMAND,
		CHANNEL_COUNT,
		SAMPLE_RATE,
		SAMPLE,
		SAMPLES_NONE, // Expecting duration
		ECHO, // Arguments get interpreted and printed as a line
		NONE_EXPECTED, // No more tokens expected
	};

protected:
	CharState charState = CharState::MAGIC_0;
	
	// Data that we've read but don't yet know what to do with.
	// Meaning will depend on state.
	// Some state changes will require flushing the buffer.
	static const size_t BUFFER_CAPACITY = 64;
	
	char buffer[BUFFER_CAPACITY];
	size_t buffered = 0;
	
	size_t lineOffset = 0;
	size_t columnOffset = 0;
	size_t byteOffset = 0;

	// Accumulated events
	std::vector<SGTAInputEvent> events;
	// Event currently being constructed, if any, one with type=NONE otherwise.
	SGTAInputEvent currentEvent;

	SGTATokenState sgtaTokenState;
	

	
	void flushCurrentSGTAInputEvent() {
		assert( (int)this->currentEvent.type >= 0 );
		assert( (int)this->currentEvent.type < (int)SGTAInputEvent::Type::MAX_INDEX );
		if( this->currentEvent.type != SGTAInputEvent::Type::NONE ) {
			this->events.push_back(std::move(this->currentEvent));
		}
	}
	
	/** Append to internal buffer */
	void append(char c) {
		if( this->buffered >= BUFFER_CAPACITY ) {
			this->errored("SGTA InputProcessor buffer overflow");
			return;
		}
		this->buffer[this->buffered++] = c;
	}
	void reset(CharState s) {
		this->charState = s;
		this->buffered = 0;
	}
	void reset(CharState s, char c) {
		this->charState = s;
		this->buffer[0] = c;
		this->buffered = 1;
	}
	void startSgtaCommand(char c) {
		this->reset(CharState::SGTA_TOKEN, c);
		this->sgtaTokenState = SGTATokenState::COMMAND;
	}
	void setState(CharState newState);
	void process(char c);
	void errored(std::string &&msg) {
		this->events.emplace_back(SGTAInputEvent::Type::PARSE_ERROR, std::move(msg));
		this->charState = CharState::DONE;
	}
	void info(std::string &&msg) {
		debog() << "InputProcessor: " << msg << "\n";
	}
	void invalidCharRead(char c);

	// Everything in the buffer is a token.
	// Will set:
	//   this->charState to the state appropriate to handle the next character
	//   this->sgtaTokenState to the state appropriate to handle the next token (if any)
	void sgtaTokenRead();
	// Called to mark end of arguments
	void sgtaCommandClosed();
	
public:
	void process(char *data, size_t size);
	void end();
	bool isDone() { return this->charState == CharState::DONE; }
	std::vector<SGTAInputEvent> takeSGTAInputEvents() {
		return std::move(this->events);
	}
};

}}
		
#define SSC(statesym) case InputProcessor::CharState::statesym: return #statesym;
#define NLE_WHITESPACE_CASES case ' ': case '\t': case '\r'
#define WHITESPACE_CASES case ' ': case '\t': case '\r': case '\n'
#define BUFFER_FORMAT_ARG (int)this->buffered, this->buffer

using InputProcessor = sg2100::sgtatool::InputProcessor;
using SGTAInputEvent = sg2100::sgtatool::SGTAInputEvent;

std::string stateName(InputProcessor::CharState s) {
	switch( s ) {
	SSC(MAGIC_0);
	SSC(SGTA_TOKEN);
	default: return ssprintf("%d", s);
	}
}

void InputProcessor::invalidCharRead(char c) {
	this->errored(ssprintf(
		"Invalid char '%c' read while in state %s at offset %zu (line %zu, column %zu)",
		c, stateName(this->charState).c_str(), this->byteOffset, this->lineOffset, this->columnOffset
	));
}

void InputProcessor::sgtaTokenRead() {
	this->charState = CharState::SGTA_NEXT_TOKEN; // Unless we determine otherwise
	
	std::string_view token(this->buffer, this->buffered);
	debog() << "sgtaTokenRead(): '" << token << "'\n";
	switch( this->sgtaTokenState ) {
	case SGTATokenState::COMMAND:
		debog() << "sgtaTokenRead(): new command: '" << token << "'\n";
		if( token.starts_with("#SGTA/1.") ) {
			// All is well, we are indeed processing that.
			this->sgtaTokenState = SGTATokenState::NONE_EXPECTED;
			break;
		} else if( token.starts_with("#SGTA/") ) {
			crash(ssprintf("Can't handle token: '%.*s'", (int)token.size(), token.data()));
		} else if( token.starts_with("#") ) {
			this->errored(ssprintf("Unrecognized stream directive '%.*s'", BUFFER_FORMAT_ARG));
		} else if( token == "echo" ) {
			this->charState = CharState::SGTA_NEXT_LINE_TOKEN;
			this->sgtaTokenState = SGTATokenState::ECHO;
			this->flushCurrentSGTAInputEvent();
			this->currentEvent.type = SGTAInputEvent::Type::SGTA_ECHO;
		} else if( token == "echo/tokens" ) {
			this->sgtaTokenState = SGTATokenState::ECHO;
			this->flushCurrentSGTAInputEvent();
			this->currentEvent.type = SGTAInputEvent::Type::SGTA_ECHO;
		} else {
			this->info(ssprintf("Unrecognized command '%.*s'", BUFFER_FORMAT_ARG));
			this->sgtaTokenState = SGTATokenState::NONE_EXPECTED;
		}
		break;
	case SGTATokenState::ECHO:
		debog() << "Adding token to 'echo' event: '" << token << "'\n";
		this->currentEvent.args.emplace_back((const char *)this->buffer, (size_t)this->buffered);
		break;
	case SGTATokenState::NONE_EXPECTED:
		debog() << "Ignoring token: " << token << "\n";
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
}
void InputProcessor::sgtaCommandClosed() {
	debog() << "sgtaCommandClosed()\n";	
	switch( this->sgtaTokenState ) {
	case SGTATokenState::NONE_EXPECTED:
		// Just as expected, woo!
		this->charState = CharState::SGTA_READY;
		break;
	case SGTATokenState::ECHO:
		this->flushCurrentSGTAInputEvent();
		break;
	default:
		this->errored(ssprintf("Don't know how to handle end of command in token state %d", this->sgtaTokenState));
		break;
	}
	// Tokenizer should take care of tokenization and token state when it parses '\n' and the first char of the next found token, respectively
}

void InputProcessor::process(char c) {
handle_the_char:
	switch( this->charState ) {
	case CharState::MAGIC_0:
		this->append(c);
		switch( c ) {
		case '.':
			this->charState = CharState::AU_1;
			goto handled;
		case 'f':
			this->charState = CharState::FLAC_1;
			goto handled;
		default:
			debog() << ssprintf("CharState::SGTA_MAGIC_0: Read a '%c'; assuming SGTA...\n", c);
			// Anything else, treat it as sgta
			this->charState = CharState::SGTA_READY;
			goto sgta_ready;
		}
	case CharState::AU_1: // '.'
		this->append(c);
		switch( c ) {
		case 's':
			this->charState = CharState::AU_2;
			goto handled;
		default:
			this->invalidCharRead(c);
			goto handled;
		}
	sgta_ready:
	case CharState::SGTA_READY:
		switch( c ) {
		WHITESPACE_CASES:
			// All no-ops!
			goto handled;
		case '#':
			this->charState = CharState::SGTA_SHARP;
			goto handled;
		default:
			debog() << ssprintf("CharState::SGTA_READY: a token is begun, starting with '%c'\n", c);
			this->startSgtaCommand(c);
			goto handled;
		}
	case CharState::SGTA_COMMENT:
		switch( c ) {
		case '\n':
			this->charState = CharState::SGTA_READY;
			goto handled;
		default:
			// Everything else we ignore!
			goto handled;
		}
	case CharState::SGTA_LINE_TOKEN:
		switch( c ) {
		case '\n':
			this->sgtaTokenRead();
			goto handle_the_char;
		default:
			this->append(c);
			goto handled;
		}
	case CharState::SGTA_TOKEN:
		switch( c ) {
		WHITESPACE_CASES:
			this->sgtaTokenRead();
			goto handle_the_char;
		default:
			this->append(c);
			goto handled;
		}
	case CharState::SGTA_NEXT_TOKEN:
		switch( c ) {
		NLE_WHITESPACE_CASES:
			// Keep lookin
			goto handled;
		case '\n':
			this->sgtaCommandClosed();
			this->charState = CharState::SGTA_READY;
			goto handled;
		default:
			this->reset(CharState::SGTA_TOKEN, c);
			goto handled;
		}		
	case CharState::SGTA_NEXT_LINE_TOKEN:
		switch( c ) {
		case '\n':
			this->sgtaCommandClosed();
			this->charState = CharState::SGTA_READY;
		default:
			// The delimiter is not part of the line token,
			// but the next character is, even if also whitspace
			this->reset(CharState::SGTA_LINE_TOKEN);
			goto handled;
		}		
	case CharState::SGTA_SHARP:
		switch( c ) {
		NLE_WHITESPACE_CASES: case '!': case '#':
			this->charState = CharState::SGTA_COMMENT;
			goto handled;
		case '\n':
			this->charState = CharState::SGTA_READY;
			goto handled;
		default:
			debog() << ssprintf("CharState::SGTA_SHARP: a stream directive? '#%c...'\n", c);
			// A stream directive!
			this->startSgtaCommand('#');
			this->append(c);
			goto handled;
		}
	case CharState::DONE:
		// Do nothing!!!
		goto handled;
	default:
		this->errored(std::string("Unimplemented char state: ") + stateName(this->charState));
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
void InputProcessor::end() {
	this->flushCurrentSGTAInputEvent();
	this->charState = CharState::DONE;
}		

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

void processSGTAInputEvents(const std::vector<SGTAInputEvent> &events) {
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
		processSGTAInputEvents(sproc.takeSGTAInputEvents());
	}
	sproc.end();
	processSGTAInputEvents(sproc.takeSGTAInputEvents());

	debog() << "Done processing stream.  Have a great day.\n";
	return 0;
}
