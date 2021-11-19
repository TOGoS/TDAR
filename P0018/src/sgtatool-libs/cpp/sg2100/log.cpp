#include <ostream>

#include <sg2100/log.hpp>
#include <sg2100/stringview.hpp>
#include <sg2100/util/stringviewtostream.hpp>

namespace sg2100 {
	namespace log {
		Logger *defaultLogger;
		int logLevel = LL_WARN;

		void log( int flags, const sg2100::StringView &path, const sg2100::StringView &message ) {
			if( defaultLogger == nullptr ) return;
			if( (flags & 0xFF) < logLevel ) return;
			
			defaultLogger->log(flags, path, message);
		}
	}
}

const char *sg2100::log::logLevelAsString(int logLevel) {
	switch( logLevel ) {
	case LL_TRACE: return "TRACE";
	case LL_DEBUG: return "DEBUG";
	case LL_INFO : return "INFO ";
	case LL_WARN : return "WARN ";
	case LL_ERROR: return "ERROR";
	case LL_FATAL: return "FATAL";
	default      : return " ??? ";
	}
}

sg2100::log::StreamLogger::StreamLogger(std::ostream &ostream, const sg2100::StringView &prefix) : ostream(ostream), prefix(prefix) {}
void sg2100::log::StreamLogger::log(int flags, const sg2100::StringView &path, const sg2100::StringView &message) {
	// TODO: A proper compiled template system lololmao
	if( this->prefix == "# ${logLevelName} " ) {
		this->ostream << "# " << logLevelAsString(flags & 0xFF) << " ";
	} else {
		this->ostream << this->prefix;
	}
	this->ostream << path << " " << message << "\n";
}
