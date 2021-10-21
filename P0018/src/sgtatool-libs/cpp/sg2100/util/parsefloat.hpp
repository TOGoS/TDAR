#ifndef SG2100_UTIL_PARSEFLOAT_H
#define SG2100_UTIL_PARSEFLOAT_H

#include <string_view>
#include <sg2100/sourcelocation.hpp>

namespace sg2100 { namespace util {
	double parseFloat(const std::string_view &str, const SourceLocation<std::string_view> &sourceLoc);
}}

#endif
