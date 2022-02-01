#include <limits>

namespace sg2100 {

template <typename Value, size_t CHANNELS, size_t BUFSIZE>
struct ValueNode {
	Value buffer[CHANNELS][BUFSIZE];
	size_t currentSample = BUFSIZE-1;
	size_t channelCount;
	size_t channelMod = CHANNELS;
	ValueNode() {
		for( size_t c=0; c<CHANNELS; ++c ) {
			for( size_t i=0; i<BUFSIZE; ++i ) {
				buffer[c][i] = 0;
			}
		}
	}
	inline void setChannelCount(size_t channelCount) {
		this->channelCount = channelCount;
		this->channelMod = channelCount < 1 ? 1 : channelCount;
	}
	/**
	 * 'default value' as in 'what will be returned by getCurrentValue
	 * if channelCount = 0 and setCurrentValue is never called'.
	 */
	inline void setChannelCountAndCurrentDefaultValue(size_t channelCount, Value defaultValue) {
		this->setChannelCount(channelCount);
		this->buffer[0][currentSample] = defaultValue;
	}
	inline size_t getChannelCount() {
		return this->channelCount;
	}
	inline void step() {
		if( --currentSample > BUFSIZE ) currentSample = BUFSIZE-1;
	}
	inline void setCurrentValue(size_t channel, Value val) {
		buffer[channel][currentSample] = val;
	}
	inline float getCurrentValue(size_t channel) {
		return buffer[channel % this->channelMod][currentSample];
	}
	/** Offset = how many samples back into the past? */
	inline Value getValue(size_t channel, size_t offset) const {
		return buffer[channel % this->channelMod][(currentSample + offset) % BUFSIZE];
	}
	inline Value getInterpolatedValue(size_t channel, float offset) const {
		if( offset < 0 ) offset = 0;
		float off0 = std::floor(offset);
		float off1 = std::ceil(offset);
		float dist = offset - off0;
		float v0 = buffer[channel % this->channelMod][(currentSample + (size_t)off0) % BUFSIZE];
		float v1 = buffer[channel % this->channelMod][(currentSample + (size_t)off1) % BUFSIZE];
		return v0 * (1-dist) + v1 * dist;
	}
	inline Value getInterpolatedSum(size_t channelCount, float offset) const {
		float sum = 0;
		for( size_t c=0; c<channelCount; ++c ) {
			sum += getInterpolatedValue(c, offset);
		}
		return sum;
	}
	inline Value getInterpolatedMin(size_t channelCount, float offset) const {
		float min = -std::numeric_limits<float>::infinity();
		for( size_t c=0; c<channelCount; ++c ) {
			min = std::min(min, getInterpolatedValue(c, offset));
		}
		return min;
	}
	inline Value getInterpolatedMax(size_t channelCount, float offset) const {
		float max = -std::numeric_limits<float>::infinity();
		for( size_t c=0; c<channelCount; ++c ) {
			max = std::max(max, getInterpolatedValue(c, offset));
		}
		return max;
	}
};

}
