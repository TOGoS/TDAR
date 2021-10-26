#ifndef P0015_HECK_HPP
#define P0015_HECK_HPP

#include <cstddef>
#include "randomgenerator.hpp"

namespace heck {
	void addRandom(float gain, float *dest, size_t length, heck::RandomGenerator &heckRand);
};

#endif
