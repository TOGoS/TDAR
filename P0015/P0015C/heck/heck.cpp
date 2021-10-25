#include "heck.hpp"

void heck::addRandom(float gain, float *dest, size_t length, heck::RandomGenerator &heckRand) {
	float mult = 2 * gain;
	for( size_t i=0; i<length; ++i ) {
		dest[i] += (heckRand.takeFloat() - 0.5f) * mult;
	}
}
