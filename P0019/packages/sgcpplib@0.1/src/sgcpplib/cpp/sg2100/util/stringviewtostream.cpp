#include <sg2100/util/stringviewtostream.hpp>

std::ostream &operator<<(std::ostream &p, const sg2100::StringView &sv) {
	p.write(sv.begin(), sv.size());
	return p;
}
