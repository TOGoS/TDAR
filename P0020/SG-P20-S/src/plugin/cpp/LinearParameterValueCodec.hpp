#ifndef SG_PLUGIN_LINEARPARAMETERVALUECODEC_H
#define SG_PLUGIN_LINEARPARAMETERVALUECODEC_H

SG_PLUGIN_NAMESPACE_OPEN

template<typename Number>
class LinearParameterValueCodec {
protected:
	typedef Number EncodedValue;
	typedef Number DecodedValue;
public:
	const DecodedValue minValue, maxValue;

	LinearParameterValueCodec(DecodedValue halfRange) :
		minValue(-halfRange), maxValue(+halfRange) {}
	LinearParameterValueCodec(DecodedValue minValue, DecodedValue maxValue) :
		minValue(minValue), maxValue(maxValue) {}

	DecodedValue decode(EncodedValue eValue) const {
		return eValue * (maxValue - minValue) + minValue;
	}
	EncodedValue encode(DecodedValue dValue) const {
		return (dValue - minValue) / (maxValue - minValue);
	}
};

SG_PLUGIN_NAMESPACE_CLOSE

#endif
