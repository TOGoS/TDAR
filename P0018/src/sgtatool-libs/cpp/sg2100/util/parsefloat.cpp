#include <cmath>
#include <sg2100/util/parsefloat.hpp>
#include <sg2100/util/ssprintf.hpp>

double sg2100::util::parseFloat(const sg2100::StringView &s, const SourceLocation<sg2100::StringView> &sl) {
	bool isNegative = false;
	double preDecimalValue = 0;
	double postDecimalValue = 0;
	unsigned int postDecimalDigits = 0;
	auto i = s.begin();
	if( i < s.end() ) {
		if( *i == '-' ) {
			isNegative = true;
			++i;
		} else if( *i == '+' ) {
			isNegative = false;
			++i;
		}
	}
	while( i < s.end() ) {
		char c = *i;
		if( c >= '0' && c <= '9' ) {
			preDecimalValue = preDecimalValue * 10 + (c - '0');
		} else if( c == '.' ) {
			++i;
			goto post_decimal_point;
		} else {
			SourceLocation<sg2100::StringView> sl2 = sl.charDelta(i - s.begin());
			throw std::runtime_error(ssprintf("Invalid character '%c' in float representation at %s", c, ((std::string)sl).c_str()));
		}
		++i;
	}
	goto done;
post_decimal_point:
	while (i < s.end()) {
		char c = *i;
		if (c >= '0' && c <= '9') {
			postDecimalValue = postDecimalValue * 10 + (c - '0');
			postDecimalDigits += 1;
		} else {
			SourceLocation<sg2100::StringView> sl2(sl.filename, sl.lineNumber, sl.columnNumber + (int)(i - s.begin()));
			throw std::runtime_error(ssprintf("Invalid character '%c' in float representation at %s", c, ((std::string)sl2).c_str()));
		}
		++i;
	}
done:
	return (isNegative ? -1 : +1) * (preDecimalValue + postDecimalValue / std::pow(10, postDecimalDigits));
}
