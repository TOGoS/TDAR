#include "numformat.hpp"
#include <string>

#if __cplusplus >= 201703L
#define INTENTIONAL_FALLTHROUGH [[fallthrough]];
#else
#define INTENTIONAL_FALLTHROUGH /* intentional fallthrough */
#endif



static void fixFloatStr(char *str) {
	size_t len = strlen(str);
	size_t lastDecimalPos = len;
	size_t lastZeroPos = len;
	ptrdiff_t i = len - 1;
	while( i >= 0 ) {
		if( str[i] == '0' ) lastZeroPos = i--;
		else break;
	}
	while( i >= 0 ) {
		switch( str[i] ) {
		case ',':
			// FIX!
			str[i] = '.';
			INTENTIONAL_FALLTHROUGH
		case '.':
			lastDecimalPos = i;
			break;
		}
		--i;
	}
	if(lastDecimalPos == lastZeroPos - 1) {
		str[lastDecimalPos] = 0;
	} else if( lastDecimalPos < lastZeroPos ) {
		str[lastZeroPos] = 0;
	}
}

void sg2100::sgtatool::sgtaFormat(float v, char *buffer, size_t length) {
	std::snprintf(buffer, length, "%f", v);
	fixFloatStr(buffer);
}
void sg2100::sgtatool::sgtaFormat(double v, char *buffer, size_t length) {
	std::snprintf(buffer, length, "%lf", v);
	fixFloatStr(buffer);
}
void sg2100::sgtatool::sgtaFormat(size_t v, char *buffer, size_t length) {
	std::snprintf(buffer, length, "%zu", v);
}
void sg2100::sgtatool::sgtaFormat(ptrdiff_t v, char *buffer, size_t length) {
	std::snprintf(buffer, length, "%zd", v);
}
