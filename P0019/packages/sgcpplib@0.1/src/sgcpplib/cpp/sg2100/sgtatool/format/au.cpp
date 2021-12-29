#include <cstdint>
#include <sg2100/sgtatool/format/au.hpp>
#include <sg2100/util/byteorder.hpp>
#include <sg2100/util/ssprintf.hpp>

using sg2100::sgtatool::format::au::SampleFormat;

uint32_t sg2100::sgtatool::format::au::sampleSize(SampleFormat sampleFormat) {
	switch(sampleFormat) {
	case SampleFormat::G711ULAW8:
	case SampleFormat::INT8:
		return 1;
	case SampleFormat::INT16_LINEAR:
		return 2;
	case SampleFormat::INT24_LINEAR:
		return 3;
	case SampleFormat::INT32_LINEAR:
		return 4;
	case SampleFormat::FLOAT32:
		return 4;
	case SampleFormat::FLOAT64:
		return 8;
	default:
		throw std::runtime_error(sg2100::util::ssprintf("Don't know sample size of Au encoding %u", (unsigned int)sampleFormat));
	}
}

// Based on advice from http://blog.bjornroche.com/2009/12/int-float-int-its-jungle-out-there.html,
// who says that the asymmetrical method (his #4) is best:

inline float decodeInt16Sample(int16_t sample) {
	return sample > 0 ? sample / (float)0x7FFF : sample / (float)-0x8000;
}

inline float decodeInt32Sample(int32_t sample) {
	return sample > 0 ? sample / (float)0x7FFFFFFF : sample / (float)-(int)0x80000000;
}

void sg2100::sgtatool::format::au::decode(const char *data, float *dest, size_t sampleCount, SampleFormat sampleFormat) {
	switch(sampleFormat) {
	case SampleFormat::FLOAT32:
		for( size_t i=0; i<sampleCount; ++i ) {
			uint32_t iv = sg2100::util::ntohl(*(uint32_t *)data);
			*dest = *(float *)&iv;
			data += 4;
			++dest;
		}
		break;
	case SampleFormat::INT32_LINEAR:
		for(size_t i = 0; i < sampleCount; ++i) {
			uint32_t iv = sg2100::util::ntohl(*(uint32_t *)data);
			*dest = decodeInt32Sample(iv);
			data += 4;
			++dest;
		}
		break;
	case SampleFormat::INT16_LINEAR:
		for(size_t i = 0; i < sampleCount; ++i) {
			uint16_t iv = sg2100::util::ntohs(*(uint16_t *)data);
			*dest = *dest = decodeInt16Sample(iv);
			data += 4;
			++dest;
		}
		break;
	default:
		throw std::runtime_error(sg2100::util::ssprintf("Don't know how to decode Au encoding %u", (unsigned int)sampleFormat));
	}
}
