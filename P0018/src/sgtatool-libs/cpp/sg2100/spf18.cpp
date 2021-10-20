#include <sg2100/sgtatool/ssprintf.hpp>
#include <sg2100/spf18.hpp>
#include <stdexcept>

const char *sg2100::spf18::eventTypeName(const sg2100::spf18::Event::Type &type) {
	using Type = sg2100::spf18::Event::Type;
	switch( type ) {
	case Type::NONE: return "(none, which is wrong)";
	case Type::CHANNEL_CONFIG: return "ChannelConfig";
	case Type::MIDI: return "MIDI";
	case Type::MQTT: return "MQTT";
	default: return "(invalid event type enum value)";
	}
}

const sg2100::spf18::ChannelConfiguration &sg2100::spf18::Event::getChannelConfig() const {
	throw std::runtime_error(sg2100::sgtatool::ssprintf("getChannelConfig on %s", this->describe().c_str()));
}
const std::vector<std::string> &sg2100::spf18::Event::getArgs() const {
	throw std::runtime_error(sg2100::sgtatool::ssprintf("getArgs on %s", this->describe().c_str()));
}
std::string sg2100::spf18::Event::describe() const {
	return sg2100::sgtatool::ssprintf("%s event", eventTypeName(this->getType()));
}
