#ifndef SGTA_SSPRINTF_H
#define SGTA_SSPRINTF_H

#include <memory>
#include <string>
#include <stdexcept>

namespace sg2100 { namespace util {
	// Needed for 5.4; might not be needed for newer ones:
	#pragma GCC diagnostic ignored "-Wformat-security"
	template<typename ... Args>
	std::string ssprintf( const char *format, Args ... args ) {
		int size_s = std::snprintf( nullptr, 0, format, args ... ) + 1; // Extra space for '\0'
		if( size_s <= 0 ){ throw std::runtime_error( "Error during formatting." ); }
		auto size = static_cast<size_t>( size_s );
		auto buf = std::unique_ptr<char[]>(new char[size]);
		std::snprintf( buf.get(), size, format, args ... );
		return std::string( buf.get(), buf.get() + size - 1 ); // We don't want the '\0' inside
	}
}}

#endif
