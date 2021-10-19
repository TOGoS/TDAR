#ifndef SG2100_UTIL_STRINGUTIL_HPP
#define SG2100_UTIL_STRINGUTIL_HPP

class std::string_view;

namespace sg2100 { namespace util {
	bool startsWith(const std::string_view &str, const char *prefix);
	const char *startsWith(const char *str, const char *prefix);
}}

#endif
