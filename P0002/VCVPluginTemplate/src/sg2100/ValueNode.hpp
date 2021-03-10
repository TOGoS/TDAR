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
	/** Offset = how many samples back into the past? */
	inline Value getValue(size_t channel, size_t offset) const {
		return buffer[channel][(currentSample + offset) % BUFSIZE];
	}
};

}
