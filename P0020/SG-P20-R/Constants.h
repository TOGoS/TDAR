#pragma once
#ifndef CONSTANTS_H
#define CONSTANTS_H

#include "JukeboxTypes.h"

#include <cstddef> // to define size_t

const std::size_t kBatchSize = 64;
const std::size_t kMaxVoices = 128;
const TJBox_Float32 kReleaseTimeSeconds = 0.3f;
const TJBox_Float32 kPi = 3.14159265358979f;
const TJBox_Float32 kSemiToneFrequencyMultiplier = 1.05946309435929f; // 12th root of 2

const TJBox_Float32 C4_PITCH = 261.6256;
const TJBox_Float32 C4_NOTE_NUMBER = 60;
const TJBox_Float32 A4_PITCH = 440;
const TJBox_Float32 A4_NOTE_NUMBER = 69;

#endif
