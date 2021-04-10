namespace sg2100 { namespace math {

constexpr inline float flooredDivisionModulo(float dividend, float divisor) {
	return dividend - divisor * std::floor(dividend / divisor);
}

constexpr inline float min(float a, float b) {
	return a < b ? a : b;
}

constexpr inline float max(float a, float b) {
	return a > b ? a : b;
}

}}
