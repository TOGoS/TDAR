#include <sg2100/sgtatool/ssprintf.hpp>
#include <sg2100/spf18.hpp>
#include <stdexcept>

const char *sg2100::spf18::eventTypeName(const sg2100::spf18::Event::Type &type) {
	using Type = sg2100::spf18::Event::Type;
	switch( type ) {
	case Type::CHANNEL_CONFIG: return "channel-config";
	case Type::MIDI: return "midi";
	default: return "invalid-event-type-value";
	}
}

const sg2100::spf18::ChannelConfiguration &sg2100::spf18::Event::getChannelConfig() const {
	throw std::runtime_error(sg2100::sgtatool::ssprintf("getChannelConfig on %s", eventTypeName(this->getType())));
}
