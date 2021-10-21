#ifndef SG2100_STRINGVIEWTOSTREAM_HPP
#define SG2100_STRINGVIEWTOSTREAM_HPP

#include <ostream>
#include <sg2100/stringview.hpp>

std::ostream &operator<<(std::ostream &p, const sg2100::StringView &sv);

#endif
