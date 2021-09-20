#include <sg2100/sgtatool/parsefloat.hpp>
#include <sg2100/sgtatool/ssprintf.hpp>

double sg2100::sgtatool::parseFloat(const std::string_view &s, const SourceLocation<std::string_view> &sl) {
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
			SourceLocation<std::string_view> sl2 = sl.charDelta(i - s.begin());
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
			SourceLocation<std::string_view> sl2(sl.filename, sl.lineNumber, sl.columnNumber + (int)(i - s.begin()));
			throw std::runtime_error(ssprintf("Invalid character '%c' in float representation at %s", c, ((std::string)sl2).c_str()));
		}
		++i;
	}
done:
	return (isNegative ? -1 : +1) * (preDecimalValue + postDecimalValue / pow(10, postDecimalDigits));
}
