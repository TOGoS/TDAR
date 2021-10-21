#include <cstring>
#include <sg2100/stringview.hpp>

#include "stringutil.hpp"

bool sg2100::util::startsWith(const sg2100::StringView &str, const char *prefix) {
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
