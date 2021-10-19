#include <iostream>

#include <sg2100/math.hpp>
#include <sg2100/sgtatool/parsefloat.hpp>
#include <sg2100/sgtatool/numformat.hpp>
#include <sg2100/sgtatool/ssprintf.hpp>

static char const * selfName;

using SVSL = sg2100::sgtatool::SourceLocation<std::string_view>;

namespace sg2100 { namespace sgtatool {
	int assertEqual(const SVSL &context, ptrdiff_t expected, ptrdiff_t actual);
	int testFlooredDivisionModulo();
	int testSourceLocation(const SVSL &context, const std::string_view &expected, const SVSL &subject);
	int testSourceLocation();
	int testParseFloat(const SVSL &context, double expected, const std::string_view &input);
	int testParseFloat();
	template<typename Number>
	int testFormatNumber(const SVSL &context, const char *expected, Number v);
	int testFormatNumber();
	int testAll();
}}

SVSL sl(const char *filename, int lineNumber) {
	return SVSL(filename, lineNumber, -1);
}

int sg2100::sgtatool::testSourceLocation(const SVSL &context, const std::string_view &expected, const SVSL &subject) {
	std::string actual = (std::string)subject;
	if( expected != actual ) {
		std::cerr << selfName << ": " << context << ": " << sg2100::sgtatool::ssprintf("expected '%.*s' but got '%s'", expected.size(), expected.data(), actual.c_str()) << "\n";
		return 1;
	}
	return 0;
}

int sg2100::sgtatool::testSourceLocation() {
	int failureCount = 0;
	failureCount += testSourceLocation(sl(__FILE__, __LINE__), "foo.txt", SVSL("foo.txt", -1, -1));
	failureCount += testSourceLocation(sl(__FILE__, __LINE__), "foo.txt:100", SVSL("foo.txt", 100, -1));
	failureCount += testSourceLocation(sl(__FILE__, __LINE__), "foo.txt:100,37", SVSL("foo.txt", 100, 37));
	return failureCount;
}

int sg2100::sgtatool::assertEqual(const SVSL &context, ptrdiff_t expected, ptrdiff_t actual) {
	if( actual != expected ) {
		std::cerr << selfName << ": " << context << ": " << sg2100::sgtatool::ssprintf("expected %zd but got %zd", expected, actual) << "\n";
		return 1;
	}
	return 0;
}
int sg2100::sgtatool::testFlooredDivisionModulo() {
	int failureCount = 0;
	failureCount += assertEqual(sl(__FILE__, __LINE__), 0, sg2100::math::flooredDivisionModulo(-20, 10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), 0, sg2100::math::flooredDivisionModulo(-10, 10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), 0, sg2100::math::flooredDivisionModulo(0, 10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), 0, sg2100::math::flooredDivisionModulo(10, 10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), 0, sg2100::math::flooredDivisionModulo(20, 10));
	
	failureCount += assertEqual(sl(__FILE__, __LINE__), 3, sg2100::math::flooredDivisionModulo(3, 10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), 3, sg2100::math::flooredDivisionModulo(13, 10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), 3, sg2100::math::flooredDivisionModulo(23, 10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), 3, sg2100::math::flooredDivisionModulo(-7, 10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), 3, sg2100::math::flooredDivisionModulo(-17, 10));

	failureCount += assertEqual(sl(__FILE__, __LINE__), 0, sg2100::math::flooredDivisionModulo(-20, -10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), 0, sg2100::math::flooredDivisionModulo(-10, -10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), 0, sg2100::math::flooredDivisionModulo(0, -10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), 0, sg2100::math::flooredDivisionModulo(10, -10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), 0, sg2100::math::flooredDivisionModulo(20, -10));
	
	failureCount += assertEqual(sl(__FILE__, __LINE__), -7, sg2100::math::flooredDivisionModulo(3, -10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), -7, sg2100::math::flooredDivisionModulo(13, -10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), -7, sg2100::math::flooredDivisionModulo(23, -10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), -7, sg2100::math::flooredDivisionModulo(-7, -10));
	failureCount += assertEqual(sl(__FILE__, __LINE__), -7, sg2100::math::flooredDivisionModulo(-17, -10));
	return failureCount;
}




int sg2100::sgtatool::testParseFloat(const SVSL &context, double expected, const std::string_view &input) {
	double actual = parseFloat(input, context);
	if( expected != actual ) {
		std::cerr << selfName << ": " << context << ": " << sg2100::sgtatool::ssprintf("expected '%lf' but got '%lf'", expected, actual) << "\n";
		return 1;
	}
	return 0;
}

int sg2100::sgtatool::testParseFloat() {
	int failureCount = 0;
	failureCount += testParseFloat(sl(__FILE__, __LINE__), 1.0, "1.0");
	failureCount += testParseFloat(sl(__FILE__, __LINE__), 0.0, ".0");
	failureCount += testParseFloat(sl(__FILE__, __LINE__), -2.0, "-2.0");
	failureCount += testParseFloat(sl(__FILE__, __LINE__), 1000.0, "1000.0");
	failureCount += testParseFloat(sl(__FILE__, __LINE__), 1.125, "1.125");
	failureCount += testParseFloat(sl(__FILE__, __LINE__), -3.5, "-3.5");
	return failureCount;
}

template<typename Number>
int sg2100::sgtatool::testFormatNumber(const SVSL &context, const char *expected, Number v) {
	char actual[100];
	sgtaFormat(v, actual, 100);
	if( strcmp(actual, expected) != 0 ) {
		std::cerr << selfName << ": " << context << ": " << sg2100::sgtatool::ssprintf("expected '%s' but got '%s'", expected, actual) << "\n";
		return 1;
	}
	return 0;
}

template int sg2100::sgtatool::testFormatNumber(const SVSL &context, const char *expected, double v);
template int sg2100::sgtatool::testFormatNumber(const SVSL &context, const char *expected, float v);
template int sg2100::sgtatool::testFormatNumber(const SVSL &context, const char *expected, size_t v);
template int sg2100::sgtatool::testFormatNumber(const SVSL &context, const char *expected, ptrdiff_t v);

int sg2100::sgtatool::testFormatNumber() {
	int failureCount = 0;
	failureCount += testFormatNumber(sl(__FILE__, __LINE__), "1", (double)1.0);
	failureCount += testFormatNumber(sl(__FILE__, __LINE__), "1", (float)1.0f);
	failureCount += testFormatNumber(sl(__FILE__, __LINE__), "123", (size_t)123);
	failureCount += testFormatNumber(sl(__FILE__, __LINE__), "-231", (ptrdiff_t)-231);

	failureCount += testFormatNumber(sl(__FILE__, __LINE__), "100.25", (double)100.25);
	failureCount += testFormatNumber(sl(__FILE__, __LINE__), "-0.125", (double)-0.125);
	failureCount += testFormatNumber(sl(__FILE__, __LINE__), "-2.5", (double)-2.5);
	failureCount += testFormatNumber(sl(__FILE__, __LINE__), "-2", (double)-2.0);
	failureCount += testFormatNumber(sl(__FILE__, __LINE__), "99.3875", (double)99.3875);

	return failureCount;
}

int sg2100::sgtatool::testAll() {
	try {
		int failureCount = 0;
		failureCount += testSourceLocation();
		failureCount += testParseFloat();
		failureCount += testFormatNumber();
		failureCount += testFlooredDivisionModulo();
		return failureCount;
	} catch( std::runtime_error &e ) {
		std::cerr << selfName << ": Caught runtime_error: " << e.what() << "\n";
		return 1;
	}
}

int main( int argc, const char **argv ) {
	selfName = argv[0];

	std::cerr << selfName << ": Starting tests...\n";

  int result = sg2100::sgtatool::testAll();
  if( result > 0 ) {
		std::cerr << selfName << ": " << sg2100::sgtatool::ssprintf("Oh no; %d tests failed\n", result);
		return 1;
	} else {
		std::cerr << selfName << ": Hooray, all unit tests passed!\n";
		return 0;
	}
}
