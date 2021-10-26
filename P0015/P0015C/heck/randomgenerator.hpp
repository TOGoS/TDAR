#ifndef P0015C_HECK_RANDOMGENERATOR_HPP
#define P0015C_HECK_RANDOMGENERATOR_HPP

#include <cstdint>

namespace heck {
	class RandomGenerator {
	private:
		uint32_t seed1, seed2, seed3;
	public:
		RandomGenerator(uint32_t seed);
		/** Returns an int32 from [0-4294967295] */
		uint32_t takeInt();
		/** Returns a float from [0-1) */
		float takeFloat();
	};
};

#endif
