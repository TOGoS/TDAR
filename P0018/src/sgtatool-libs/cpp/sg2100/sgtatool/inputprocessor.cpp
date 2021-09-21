#include <sg2100/sgtatool/crash.hpp>
#include <sg2100/sgtatool/inputprocessor.hpp>
#include <sg2100/sgtatool/ssprintf.hpp>

#define SSC(statesym) case InputProcessor::CharState::statesym: return #statesym;
#define NLE_WHITESPACE_CASES case ' ': case '\t': case '\r'
#define WHITESPACE_CASES case ' ': case '\t': case '\r': case '\n'
#define BUFFER_FORMAT_ARG (int)this->buffered, this->buffer

using InputProcessor = sg2100::sgtatool::InputProcessor;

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
			this->currentEvent.type = Event::Type::SGTA_ECHO;
		} else if( token == "echo/tokens" ) {
			this->sgtaTokenState = SGTATokenState::ECHO;
			this->flushCurrentSGTAInputEvent();
			this->currentEvent.type = Event::Type::SGTA_ECHO;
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
