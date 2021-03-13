namespace sg2100 {

template <typename Value, size_t CHANNELS, size_t BUFSIZE>
struct ValueNode {
	Value buffer[CHANNELS][BUFSIZE];
	size_t currentSample = BUFSIZE-1;
	inline void step() {
		if( --currentSample > BUFSIZE ) currentSample = BUFSIZE-1;
	}
	inline void setCurrentValue(size_t channel, Value val) {
		buffer[channel][currentSample] = val;
	}
	inline float getCurrentValue(size_t channel) {
		return buffer[channel][currentSample];
	}
	/** Offset = how many samples back into the past? */
	inline Value getValue(size_t channel, size_t offset) const {
		return buffer[channel][(currentSample + offset) % BUFSIZE];
	}
	inline Value getValueLinearInterpolated(size_t channel, float offset) const {
		if( offset < 0 ) offset = 0;
		float off0 = std::floor(offset);
		float off1 = std::ceil(offset);
		float dist = offset - off0;
		float v0 = buffer[channel][(currentSample + (size_t)off0) % BUFSIZE];
		float v1 = buffer[channel][(currentSample + (size_t)off1) % BUFSIZE];
		return v0 * (1-dist) + v1 * dist;
	}
};

}
