#ifndef SG2100_MATH_HPP
#define SG2100_MATH_HPP

#include <cmath>

// TODO: Move to a dedicated SG2100 library
namespace sg2100 { namespace math {

inline float flooredDivisionModulo(float dividend, float divisor) {
	return dividend - divisor * std::floor(dividend / divisor);
}

constexpr inline ptrdiff_t flooredDivisionModulo(ptrdiff_t dividend, ptrdiff_t divisor) {
	return dividend - divisor * (dividend / divisor);
}

constexpr inline float min(float a, float b) {
	return a < b ? a : b;
}

constexpr inline float max(float a, float b) {
	return a > b ? a : b;
}

constexpr inline float sampleIndexToInstant(ptrdiff_t x) {
	return x + 0.5f;
}

}}

#endif
