#include <functional>

namespace sg2100 {

class Oversampler {
public:
	static inline float average(float *offsets, int subsampleCount, std::function<float(float)> generator) {
		float sum = 0;
		for( int i=subsampleCount-1; i >= 0; --i ) {
			sum += generator(offsets[i]);
		}
		return sum / subsampleCount;
	}
};

}
