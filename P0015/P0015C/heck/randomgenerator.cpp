#include "randomgenerator.hpp"

heck::RandomGenerator::RandomGenerator(uint32_t seed)
	: seed1(seed)
	, seed2(seed)
	, seed3(seed)
{}

float heck::RandomGenerator::takeFloat() {
	return this->takeInt() / 4294967296.0f;
}

uint32_t heck::RandomGenerator::takeInt() {
	uint32_t b = (((seed1 << 13) ^ seed1) >> 19);
	seed1 = (uint32_t)(((seed1 & 4294967294) << 12) ^ b);
	b = (((seed2 << 2) ^ seed2) >> 25);
	seed2 = (uint32_t)(((seed2 & 4294967288) << 4) ^ b);
	b = (((seed3 << 3) ^ seed3) >> 11);
	seed3 = (uint32_t)(((seed3 & 4294967280) << 17) ^ b);
	return (seed1 ^ seed2 ^ seed3);
}
