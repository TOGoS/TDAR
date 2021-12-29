#include <sg2100/math.hpp>

namespace sg2100 { namespace util {

class SlewLimiter {
public:
	// These defaults may be reasonable to avoid clicks
	// from changes in a gain parameter whose value is in decibels
	float downRate = 60;
	float upRate = 60;
	float rateDenominator = 0.05; // i.e. 50ms
	float minValue = -60;
	float maxValue = +60;
	float currentValue = minValue;

	float update(float targetValue, float time, float timeDenominator) {
		float minLimited = sg2100::math::max(
			this->minValue,
			this->currentValue - downRate * time / rateDenominator / timeDenominator
		);
		float maxLimited = sg2100::math::min(
			this->maxValue,
			this->currentValue + upRate * time / rateDenominator / timeDenominator
		);
		return this->currentValue = sg2100::math::clamp(targetValue, minLimited, maxLimited);
	}
};

}}
