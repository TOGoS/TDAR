#ifndef SG2100_UTIL_PARSEFLOAT_H
#define SG2100_UTIL_PARSEFLOAT_H

#include <sg2100/stringview.hpp>
#include <sg2100/sourcelocation.hpp>

namespace sg2100 { namespace util {
	/** a.k.a. 'horse bloat */
	double parseFloat(const sg2100::StringView &str, const SourceLocation<sg2100::StringView> &sourceLoc);
}}

#endif
