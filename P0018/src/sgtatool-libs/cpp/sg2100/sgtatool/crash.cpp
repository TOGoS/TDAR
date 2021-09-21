#include <iostream>
#include <string_view>
#include <sg2100/sgtatool/crash.hpp>

void sg2100::sgtatool::crash(const std::string_view &message) {
	std::cerr << message << "\n";
	exit(1);
}
