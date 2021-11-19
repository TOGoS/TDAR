#include <iostream>
#include <sg2100/sgtatool/crash.hpp>
#include <sg2100/stringview.hpp>
#include <sg2100/util/stringviewtostream.hpp>

void sg2100::sgtatool::crash(const sg2100::StringView &message) {
	std::cerr << message << "\n";
	exit(1);
}
