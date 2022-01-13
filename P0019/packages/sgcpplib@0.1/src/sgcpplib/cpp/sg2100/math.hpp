#ifndef SG2100_MATH_HPP
#define SG2100_MATH_HPP

#include <cmath>
#include <cstddef>

// Sometimes these are macros and that messes us up.
// So undefine them.
#undef min
#undef max

// TODO: Move to a dedicated SG2100 library
namespace sg2100 { namespace math {

inline float flooredDivisionModulo(float dividend, float divisor) {
	return dividend - divisor * std::floor(dividend / divisor);
}

template<class Intlike>
inline typename std::enable_if<std::is_integral<Intlike>::value, Intlike>::type
flooredDivisionModulo(Intlike dividend, Intlike divisor) {
	// There may be a better way to accomplish this idfk
	Intlike floor = divisor * (dividend / divisor);
	// Because / rounds up for negative cases, we need to adjust:
	if(      divisor > 0 && dividend < floor ) floor -= divisor;
	else if( divisor < 0 && dividend > floor ) floor -= divisor;
	return dividend - floor;
}

template<class T>
constexpr inline T min(T a, T b) {
	return a < b ? a : b;
}

// Max with more arguments, to put off having to generate max(max(a,b),c), etc.

template<class T>
constexpr inline T max(T a, T b) {
	return a > b ? a : b;
}
template<class T>
constexpr inline T max(T a, T b, T c) {
	return max(max(a,b),c);
}
template<class T>
constexpr inline T max(T a, T b, T c, T d) {
	return max(max(a,b),max(c,d));
}


constexpr inline float clamp(float a, float floor, float ceiling) {
	return min(ceiling, max(a, floor));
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
