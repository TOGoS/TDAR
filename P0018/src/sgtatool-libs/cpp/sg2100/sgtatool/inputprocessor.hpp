#include <iostream>
#include <limits>
#include <vector>
#include <cassert>
#include <sg2100/sgtatool/format/au.hpp>
#include <sg2100/util/exchange.hpp>
#include <sg2100/util/byteorder.hpp>
#include <sg2100/util/ssprintf.hpp>

namespace sg2100 { namespace sgtatool {
	class InputProcessor;
}}

/**
* Handles whatever byte stream is fed to it, updating its internal state
* and the event list as it goes.
* General use: feed data, take and handle events, repeat.
*/
class sg2100::sgtatool::InputProcessor {
public:
	struct Event {
		enum class Type {
			NONE,
			// Events:
			MQTT,
			MIDI,
			OSC,
			// Sample data:
			SAMPLE_DATA,
			// Extra plumbing:
			SGTA_ECHO, // For testing purposes
			FLUSH, // Signals to process any pending events
			// Errors and logging:
			PARSE_ERROR,
			WARNING,
			DEBUG_INFO,
			TRACE,
			// Fake:
			MAX_INDEX
		} type;

		std::vector<std::string> args;
		size_t channelCount;
		size_t sampleCount; // in samples
		float sampleRate;
		std::vector<float> sampleData; // Must be at least channelCount * duration data

		Event(Type t) noexcept :
			type(t),
			channelCount(0),
			sampleCount(0),
			sampleRate(std::numeric_limits<float>::signaling_NaN()) { }
		Event() noexcept : Event(Type::NONE) {}
		Event(Type type, std::string &&arg0) noexcept : Event(type) {
			this->args.push_back(std::move(arg0));
		}
		/**
		 * Copies the source event and mostly resets 'contained' properties.
		 * Properties that act as defaults for future events (channelCount, sampleRate...)
		 * are left alone.
		 */
		Event(Event &&o) noexcept :
			type(sg2100::util::exchange(o.type, Event::Type::NONE)),
			args(std::move(o.args)),
			channelCount(o.channelCount), // Leave channel count alone for parsing purposes
			sampleCount(sg2100::util::exchange(o.sampleCount, 0)),
			sampleRate(o.sampleRate), // Leave sample rate alone for parsing purposes
			sampleData(std::move(o.sampleData)) { }

		/**
		 * Adjusts duration based on number of samples provided,
		 * iff channelCount is non-zero.
		 * Removes any extra samples.
		 * Returns the number of 'extra' samples that were removed,
		 * which should be zero if input is well-formed!
		 */
		size_t fixDuration() {
			if( this->channelCount > 0 ) {
				this->sampleCount = this->sampleData.size() / this->channelCount;
			}
			// The rest is just sanity checking:
			size_t expectedSampleCount = this->sampleCount * this->channelCount;
			size_t extraSamples = this->sampleData.size() - expectedSampleCount;
			this->sampleData.resize(expectedSampleCount);
			return extraSamples;
		}

		std::string describe() const;
	};

public:
	InputProcessor(const char *filename)
		: filename(filename), byteOffset(0), lineOffset(0), columnOffset(0) { }

	enum class CharState {
		MAGIC_0, // At beginning of file, ready to read magic number, if any

		AU_1, // "." read
		AU_2, // ".s" read
		AU_3, // ".sn" read
		AU_HEADER, // ".snd" (0x2e736e6) + partial Au header read
		AU_DATA, // Reading AU sample data

		FLAC_1, // "f"
		FLAC_2, // "fL"
		FLAC_3, // "fLa"
		FLAC_4, // "fLaC"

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
		SAMPLES,
		SAMPLES_NONE, // Expecting duration
		ECHO, // Arguments get interpreted and printed as a line
		MQTT_KEY,
		MQTT_VALUE,
		NONE_EXPECTED, // No more tokens expected
		NONE_EXPECTED_PLEASE_FLUSH, // No more tokens expected
	};

protected:
	CharState charState = CharState::MAGIC_0;

	static const size_t BUFFER_CAPACITY = 64;

	// Data that we've read but don't yet know what to do with.
	// Meaning will depend on state.
	// Some state changes will require flushing the buffer.
	char buffer[BUFFER_CAPACITY];
	size_t buffered = 0;

	// Current position in the stream; incremented *after* character is processed
	std::string filename;
	size_t lineOffset = 0;
	size_t columnOffset = 0;
	size_t byteOffset = 0;

	union {
		struct {
			size_t remainingPadding;
			size_t remainingData;
			sg2100::sgtatool::format::au::SampleFormat sampleFormat;
			size_t auMinDataChunkSize;
			size_t auMaxDataChunkSize; // Flush buffer to samples every this many (at most) bytes
		} au;
		struct {
			SGTATokenState tokenState;
			size_t tokenLineOffset, tokenColumnOffset;
		} sgta;
	} parseState;

	SGTATokenState &sgtaTokenState = parseState.sgta.tokenState;

	// Accumulated events
	std::vector<Event> events;
	// Event currently being constructed, if any, one with type=NONE otherwise.
	Event currentEvent;

	void flushCurrentEvent();

	/** Append to internal buffer */
	void append(char c) {
		if( this->buffered >= BUFFER_CAPACITY ) {
			this->unrecoverableParseError("SGTA InputProcessor buffer overflow");
			return;
		}
		this->buffer[this->buffered++] = c;
	}
	void reset(CharState s) {
		this->charState = s;
		this->buffered = 0;
	}

	void auHeaderRead(uint32_t *auHeader, uint32_t size);
	void flushAuData();

	// Switch to new char state and append a character
	void reset(CharState s, char c) {
		this->charState = s;
		this->buffer[0] = c;
		this->buffered = 1;
		if( s == CharState::SGTA_TOKEN ) {
			this->parseState.sgta.tokenLineOffset = this->lineOffset;
			this->parseState.sgta.tokenColumnOffset = this->columnOffset;
		}
	}
	void startSgtaCommand(char c) {
		this->reset(CharState::SGTA_TOKEN, c);
		this->parseState.sgta.tokenState = SGTATokenState::COMMAND;
	}
	void process(char c);

	template<typename ... Args>
	void unrecoverableParseError(const char *format, Args ... args) {
		this->info(Event::Type::PARSE_ERROR, format, args ...);
		this->charState = CharState::DONE;
	}

	template<typename ... Args>
	void info(Event::Type type, const char *format, Args ... args) {
		this->events.emplace_back(type, sg2100::util::ssprintf(format, args ...));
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
	std::vector<Event> takeEvents() {
		return std::move(this->events);
	}
};
