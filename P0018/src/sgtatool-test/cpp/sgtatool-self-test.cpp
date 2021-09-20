#include <iostream>

#include <sg2100/sgtatool/parsefloat.hpp>
#include <sg2100/sgtatool/ssprintf.hpp>

static char const * selfName;

using SVSL = sg2100::sgtatool::SourceLocation<std::string_view>;

namespace sg2100 { namespace sgtatool {
	int testSourceLocation(const SVSL &context, const std::string_view &expected, const SVSL &subject);
	int testSourceLocation();
	int testParseFloat(const SVSL &context, double expected, const std::string_view &input);
	int testParseFloat();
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

int sg2100::sgtatool::testAll() {
	try {
		return testParseFloat();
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
