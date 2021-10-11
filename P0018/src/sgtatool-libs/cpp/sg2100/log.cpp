#include <string_view>
#include <ostream>

#include <sg2100/log.hpp>

namespace sg2100 {
	namespace log {
		Logger *defaultLogger;
		int logLevel = LL_WARN;

		void log( int flags, const std::string_view &path, const std::string_view &message ) {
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

sg2100::log::StreamLogger::StreamLogger(std::ostream &ostream, const std::string_view &prefix) : ostream(ostream), prefix(prefix) {}
void sg2100::log::StreamLogger::log(int flags, const std::string_view &path, const std::string_view &message) {
	// TODO: A proper compiled template system lololmao
	if( this->prefix == "# ${logLevelName} " ) {
		this->ostream << "# " << logLevelAsString(flags & 0xFF) << " ";
	} else {
		this->ostream << this->prefix;
	}
	this->ostream << path << " " << message << "\n";
}
