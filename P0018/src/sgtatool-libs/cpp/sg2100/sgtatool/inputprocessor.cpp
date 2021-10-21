#include <cassert>
#include <limits>
#include <cmath>
#include <sg2100/sgtatool/crash.hpp>
#include <sg2100/sgtatool/inputprocessor.hpp>
#include <sg2100/util/parsefloat.hpp>
#include <sg2100/util/ssprintf.hpp>
#include <sg2100/util/stringutil.hpp>

#define SSC(statesym) case InputProcessor::CharState::statesym: return #statesym;
#define NLE_WHITESPACE_CASES case ' ': case '\t': case '\r'
#define WHITESPACE_CASES case ' ': case '\t': case '\r': case '\n'

using InputProcessor = sg2100::sgtatool::InputProcessor;

const size_t invalidStateMessageBufferSize = 128;
static char invalidStateMessageBuffer[invalidStateMessageBufferSize];

const char *charStateName(InputProcessor::CharState s) {
	switch( s ) {
	SSC(MAGIC_0);
	SSC(SGTA_TOKEN);
	default:
		snprintf(invalidStateMessageBuffer, invalidStateMessageBufferSize, "invalid char state with ID %d", (int)s);
		return invalidStateMessageBuffer;
	}
}

const char *eventTypeName(InputProcessor::Event::Type t) {
	using Type = InputProcessor::Event::Type;
	switch( t ) {
	case Type::MIDI: return "MIDI";
	case Type::MQTT: return "MQTT";
	case Type::NONE: return "none";
	case Type::OSC: return "OSC";
	case Type::SAMPLE_DATA: return "sample data";
	case Type::SGTA_ECHO: return "SGTA echo";
	case Type::PARSE_ERROR: return "parse error";
	case Type::DEBUG_INFO: return "debug info";
	case Type::TRACE: return "trace";
	default:
		snprintf(invalidStateMessageBuffer, invalidStateMessageBufferSize, "invalid event type with ID %d", (int)t);
		return invalidStateMessageBuffer;
	}
}

std::string InputProcessor::Event::describe() const {
	std::string desc;
	desc += eventTypeName(this->type);
	desc += " event";
	switch( this->type ) {
	case Type::MQTT:
		desc += " (key=\"" + this->args[0] += "\", value=\"" + this->args[1] + "\")";
		break;
	case Type::SAMPLE_DATA:
		desc += sg2100::util::ssprintf(" (%zu channels of %zu samples)", this->channelCount, this->sampleCount);
		break;
	}
	return desc;
};

void InputProcessor::flushCurrentEvent() {
	assert( (int)this->currentEvent.type >= 0 );
	assert( (int)this->currentEvent.type < (int)Event::Type::MAX_INDEX );
	if( this->currentEvent.type == Event::Type::NONE ) return;

	this->info(Event::Type::TRACE, "InputProcessor::flushCurrentEvent(): Flushing %s", this->currentEvent.describe().c_str());
	this->currentEvent.fixDuration();
	this->info(Event::Type::TRACE, "InputProcessor::flushCurrentEvent(): ...%zu channels of %zu samples after fixDuration()", this->currentEvent.channelCount, this->currentEvent.sampleCount);

	// some things should carry over to the new currentEvent:
	float oldSampleRate = this->currentEvent.sampleRate;
	size_t oldChannelCount = this->currentEvent.channelCount;

	this->events.push_back(std::move(this->currentEvent));

	assert(this->currentEvent.sampleRate == oldSampleRate || std::isnan(oldSampleRate) && std::isnan(this->currentEvent.sampleRate));
	assert(this->currentEvent.channelCount == oldChannelCount);
}

void InputProcessor::invalidCharRead(char c) {
	this->unrecoverableParseError(
		"Invalid char '%c' read while in state %s at offset %zu (line %zu, column %zu)",
		c, charStateName(this->charState), this->byteOffset, this->lineOffset, this->columnOffset
	);
}

void InputProcessor::sgtaTokenRead() {
	this->charState = CharState::SGTA_NEXT_TOKEN; // Unless later determined otherwise

	sg2100::StringView token(this->buffer, this->buffered);
	this->info(Event::Type::TRACE, "InputProcessor::sgtaTokenRead(): token: '%.*s'", token.size(), token.data());
	switch( this->sgtaTokenState ) {
	case SGTATokenState::CHANNEL_COUNT:
		assert(this->currentEvent.sampleData.empty());
		this->currentEvent.channelCount = (size_t)sg2100::util::parseFloat(token, SourceLocation<sg2100::StringView>(this->filename, this->lineOffset + 1, this->columnOffset + 1));
		this->sgtaTokenState = SGTATokenState::NONE_EXPECTED;
		break;
	case SGTATokenState::COMMAND:
		this->info(Event::Type::TRACE, "InputProcessor::sgtaTokenRead(): new command: '%.*s'", token.size(), token.data());
		if( sg2100::util::startsWith(token, "#SGTA/1.") ) {
			// All is well, we are indeed processing that.
			this->sgtaTokenState = SGTATokenState::NONE_EXPECTED;
			break;
		} else if( sg2100::util::startsWith(token, "#SGTA/") ) {
			this->unrecoverableParseError("Can't handle token: '%.*s'", (int)token.size(), token.data());
		} else if( sg2100::util::startsWith(token, "#") ) {
			this->unrecoverableParseError("Unrecognized stream directive '%.*s'", (int)token.size(), token.data());
		} else if( token == "echo" ) {
			this->flushCurrentEvent();
			this->charState = CharState::SGTA_NEXT_LINE_TOKEN;
			this->sgtaTokenState = SGTATokenState::ECHO;
			this->currentEvent.type = Event::Type::SGTA_ECHO;
		} else if( token == "echo/tokens" ) {
			this->flushCurrentEvent();
			this->sgtaTokenState = SGTATokenState::ECHO;
			this->currentEvent.type = Event::Type::SGTA_ECHO;
		} else if( token == "event/mqtt" ) {
			this->flushCurrentEvent();
			this->sgtaTokenState = SGTATokenState::MQTT_KEY;
			this->currentEvent.type = Event::Type::MQTT;
		} else if( token == "sample-data" ) {
			this->flushCurrentEvent();
			this->sgtaTokenState = SGTATokenState::SAMPLES;
			this->currentEvent.type = Event::Type::SAMPLE_DATA;
		} else if( token == "sample-data/none" ) {
			this->flushCurrentEvent();
			this->sgtaTokenState = SGTATokenState::SAMPLES_NONE;
			this->currentEvent.type = Event::Type::SAMPLE_DATA;
		} else if( token == "channel-count" ) {
			this->flushCurrentEvent();
			this->sgtaTokenState = SGTATokenState::CHANNEL_COUNT;
		} else if( token == "sample-rate" ) {
			this->flushCurrentEvent();
			this->sgtaTokenState = SGTATokenState::SAMPLE_RATE;
			break;
		} else {
			this->info(Event::Type::WARNING, "Unrecognized command '%.*s'", (int)token.size(), token.data());
			this->sgtaTokenState = SGTATokenState::NONE_EXPECTED;
		}
		break;
	case SGTATokenState::ECHO:
		this->info(Event::Type::TRACE, "InputProcessor::sgtaTokenRead(): Adding token to 'echo' event: '%.*s'", token.size(), token.data());
		this->currentEvent.args.emplace_back((const char *)this->buffer, (size_t)this->buffered);
		break;
	case SGTATokenState::MQTT_KEY:
		assert(this->currentEvent.args.size() == 0);
		this->currentEvent.args.emplace_back(token);
		this->charState = CharState::SGTA_NEXT_LINE_TOKEN;
		this->sgtaTokenState = SGTATokenState::MQTT_VALUE;
		break;
	case SGTATokenState::MQTT_VALUE:
		assert(this->currentEvent.args.size() == 1);
		this->currentEvent.args.emplace_back(token);
		this->sgtaTokenState = SGTATokenState::NONE_EXPECTED_PLEASE_FLUSH;
		break;
	case SGTATokenState::NONE_EXPECTED:
		this->info(Event::Type::TRACE, "InputProcessor::sgtaTokenRead(): Ignoring token '.*s'", (int)token.size(), token.data());
		break;
	case SGTATokenState::SAMPLES:
		this->currentEvent.sampleData.push_back((float)sg2100::util::parseFloat(token, SourceLocation<sg2100::StringView>(this->filename, this->lineOffset+1, this->columnOffset+1)));
		break;
	case SGTATokenState::SAMPLES_NONE:
		this->currentEvent.sampleCount = (size_t)sg2100::util::parseFloat(token, SourceLocation<sg2100::StringView>(this->filename, this->lineOffset+1, this->columnOffset+1));
		this->info(Event::Type::TRACE, "InputProcessor::sgtaTokenRead(): Parsing sample-data/none count, '%.*s' as %zu", token.size(), token.data(), this->currentEvent.sampleCount);
		this->sgtaTokenState = SGTATokenState::NONE_EXPECTED_PLEASE_FLUSH;
		break;
	case SGTATokenState::SAMPLE_RATE:
		assert(this->currentEvent.sampleData.empty());
		this->currentEvent.sampleRate = (float)sg2100::util::parseFloat(token, SourceLocation<sg2100::StringView>(this->filename, this->lineOffset+1, this->columnOffset+1));
		this->sgtaTokenState = SGTATokenState::NONE_EXPECTED_PLEASE_FLUSH;
		break;
	default:
		this->unrecoverableParseError("Don't know how to handle any token in token state %d", this->sgtaTokenState);
		break;
	}
}
void InputProcessor::sgtaCommandClosed() {
	this->charState = CharState::SGTA_READY; // Unless later determined otherwise

	this->info(Event::Type::TRACE, "InputProcessor::sgtaCommandClosed(): sgtaCommandClosed()");
	switch( this->sgtaTokenState ) {
	case SGTATokenState::SAMPLES:
		this->flushCurrentEvent();
		break;
	case SGTATokenState::NONE_EXPECTED:
		// Just as expected, woo!
		break;
	case SGTATokenState::ECHO:
	case SGTATokenState::MQTT_VALUE:
	case SGTATokenState::NONE_EXPECTED_PLEASE_FLUSH:
		this->flushCurrentEvent();
		break;
	default:
		this->unrecoverableParseError("Don't know how to handle end of command in token state %d", this->sgtaTokenState);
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
			this->info(Event::Type::TRACE, "InputProcessor::process(): CharState::SGTA_MAGIC_0: Read a '%c'; assuming SGTA...", c);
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
			this->info(Event::Type::TRACE, "InputProcessor::process(): CharState::SGTA_READY: a token is begun, starting with '%c'", c);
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
			goto handled;
		default:
			this->reset(CharState::SGTA_TOKEN, c);
			goto handled;
		}		
	case CharState::SGTA_NEXT_LINE_TOKEN:
		switch( c ) {
		case '\n':
			this->sgtaCommandClosed();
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
			this->info(Event::Type::TRACE, "InputProcessor::process(): CharState::SGTA_SHARP: a stream directive? '#%c...'", c);
			// A stream directive!
			this->startSgtaCommand('#');
			this->append(c);
			goto handled;
		}
	case CharState::DONE:
		// Do nothing!!!
		goto handled;
	default:
		this->unrecoverableParseError("Unimplemented char state: %s", charStateName(this->charState));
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
	this->flushCurrentEvent();

	this->currentEvent.type = Event::Type::FLUSH;
	this->flushCurrentEvent();

	this->charState = CharState::DONE;
}
