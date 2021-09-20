#ifndef SG2100_SGTATOOL_PARSEFLOAT_H
#define SG2100_SGTATOOL_PARSEFLOAT_H

#include <string_view>
#include <sg2100/sgtatool/sourcelocation.hpp>

namespace sg2100 {
	namespace sgtatool {
		double parseFloat(const std::string_view &str, const SourceLocation<std::string_view> &sourceLoc);
	}
}

#endif
