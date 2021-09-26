#ifndef SG2100_LOG_HPP
#define SG2100_LOG_HPP

#include <string>
#include <string_view>
#include <ostream>
#include <sg2100/sgtatool/ssprintf.hpp>

namespace sg2100 {
	namespace log {
		enum Level {
			LL_FATAL = 100,
			LL_ERROR = 90,
			LL_WARN  = 80,
			LL_INFO  = 70,
			LL_DEBUG = 60,
			LL_TRACE = 50,
		};

		const char *logLevelAsString(int logLevel);

		class Logger {
		public:
			virtual void log( int flags, const std::string_view &path, const std::string_view &message ) {};
		};
		
		class StreamLogger : public Logger {
			std::ostream &ostream;
			std::string prefix;
		public:
			StreamLogger(std::ostream &ostream, const std::string_view &prefix);
			virtual void log( int flags, const std::string_view &path, const std::string_view &message ) override;
		};
		
		extern Logger *defaultLogger;
		extern int logLevel; // Only log messages with (flags & 0xFF) >= this
		
		void log( int flags, const std::string_view &path, const std::string_view &message );

		template<typename ... Args>
		void LOG( int flags, const std::string_view &path, const char *format, Args ... args ) {
			if( defaultLogger == nullptr ) return;
			if( (flags & 0xFF) < logLevel ) return;
			
			std::string message = sg2100::sgtatool::ssprintf(format, args ...);
			defaultLogger->log( flags, path, message );
		}
	}
}

template<typename ... Args>
void SG_TRACE(const std::string_view &path, const char *format, Args ... args ) {
	sg2100::log::LOG(sg2100::log::LL_TRACE, path, format, args ...);
}

template<typename ... Args>
void SG_DEBUG(const std::string_view &path, const char *format, Args ... args ) {
	sg2100::log::LOG(sg2100::log::LL_DEBUG, path, format, args ...);
}

template<typename ... Args>
void SG_INFO(const std::string_view &path, const char *format, Args ... args ) {
	sg2100::log::LOG(sg2100::log::LL_INFO, path, format, args ...);
}

template<typename ... Args>
void SG_WARN(const std::string_view &path, const char *format, Args ... args ) {
	sg2100::log::LOG(sg2100::log::LL_WARN, path, format, args ...);
}

#endif
