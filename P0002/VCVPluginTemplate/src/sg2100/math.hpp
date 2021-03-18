namespace sg2100 { namespace math {

constexpr inline float flooredDivisionModulo(float dividend, float divisor) {
	return dividend - divisor * std::floor(dividend / divisor);
}

}}
