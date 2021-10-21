#ifndef SG2100_UTIL_STRINGUTIL_HPP
#define SG2100_UTIL_STRINGUTIL_HPP

//class sg2100::StringView;

namespace sg2100 { namespace util {
	bool startsWith(const sg2100::StringView &str, const char *prefix);
	const char *startsWith(const char *str, const char *prefix);
}}

#endif
