#ifndef SG2100_SGTATOOL_FORMAT_AU_HPP
#define SG2100_SGTATOOL_FORMAT_AU_HPP

#include <cstdint>

namespace sg2100 { namespace sgtatool { namespace format { namespace au {
	enum class SampleFormat : uint32_t {
		G711ULAW8 = 1,
		INT8 = 2,
		INT16_LINEAR = 3,
		INT24_LINEAR = 4,
		INT32_LINEAR = 5,
		FLOAT32 = 6,
		FLOAT64 = 7,
	};

	uint32_t sampleSize(SampleFormat sampleFormat);
	void decode(const char *data, float *dest, size_t sampleCount, SampleFormat sampleFormat);

	static const uint32_t AU_MAGIC_NUMBER = 0x2e736e64;
	static const uint32_t AU_HEADER_ELEMENT_COUNT = 6;
	static const uint32_t AU_HEADER_SIZE = AU_HEADER_ELEMENT_COUNT * 4;
}}}}

#endif
