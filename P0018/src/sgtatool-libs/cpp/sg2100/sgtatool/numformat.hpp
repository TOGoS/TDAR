#include <cstring>
#include <cstddef>

namespace sg2100 { namespace sgtatool {
	void sgtaFormat(double v, char *buffer, size_t length);
	void sgtaFormat(float v, char *buffer, size_t length);
	void sgtaFormat(size_t v, char *buffer, size_t length);
	void sgtaFormat(ptrdiff_t v, char *buffer, size_t length);
} }
