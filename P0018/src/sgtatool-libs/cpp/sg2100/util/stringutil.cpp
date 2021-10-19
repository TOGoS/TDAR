#include <cstring>
#include <string_view>

#include "stringutil.hpp"

bool sg2100::util::startsWith(const std::string_view &str, const char *prefix) {
	size_t prefixLength = strlen(prefix);
	return prefixLength <= str.size() && strncmp(str.data(), prefix, prefixLength) == 0;
}

const char *sg2100::util::startsWith(const char *str, const char *prefix) {
	size_t prefixLength = strlen(prefix);
	if( strncmp(str, prefix, prefixLength) == 0 ) {
		return str + prefixLength;
	} else {
		return nullptr;
	}
}
