#ifndef SG2100_MATH_HPP
#define SG2100_MATH_HPP

#include <cmath>
#include <cstddef>

// TODO: Move to a dedicated SG2100 library
namespace sg2100 { namespace math {

inline float flooredDivisionModulo(float dividend, float divisor) {
	return dividend - divisor * std::floor(dividend / divisor);
}

inline ptrdiff_t flooredDivisionModulo(ptrdiff_t dividend, ptrdiff_t divisor) {
	// There may be a better way to accomplish this idfk
	ptrdiff_t floor = divisor * (dividend / divisor);
	// Because / rounds up for negative cases, we need to adjust:
	if(      divisor > 0 && dividend < floor ) floor -= divisor;
	else if( divisor < 0 && dividend > floor ) floor -= divisor;
	return dividend - floor;
}

inline int flooredDivisionModulo(int dividend, int divisor) {
	return (int)flooredDivisionModulo((ptrdiff_t)dividend, (ptrdiff_t)divisor);
}

constexpr inline float min(float a, float b) {
	return a < b ? a : b;
}

constexpr inline float max(float a, float b) {
	return a > b ? a : b;
}

// How do our wavetables map an instant to index of sample data?
// If data at offset 0 represents the instant at 0.5 samples,
// then we need to add/substract 0.5.
template<class Num>
constexpr inline float sampleIndexToInstant(Num x) {
	return x + 0.5f;
}
template<class Num>
constexpr inline float sampleInstantToIndex(Num x) {
	return x - 0.5f;
}


}}

#endif
