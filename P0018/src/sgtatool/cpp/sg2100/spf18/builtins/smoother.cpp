#include "smoother.hpp"

using sg2100::spf18;
using Smoother = sg2100::spf18::builtins::Smoother;

void Smoother::processEvents(const std::vector<Event> &inEvents, std::vector<Event> &outEvents) {
  // No-op for now lmao
}

void Smoother::processSamples(int sampleCount, float sampleRate, const SampleData inSamples, SampleData outSamples, std::vector<Event> outEvents) {
  // No-op for now lmao
}
