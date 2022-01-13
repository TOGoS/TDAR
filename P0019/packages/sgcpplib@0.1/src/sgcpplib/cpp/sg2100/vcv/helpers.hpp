#include <rack.hpp>

namespace sg2100 { namespace vcv {

template <class TWidget>
TWidget *centerWidget(const rack::Vec &pos, TWidget *o) {
	o->box.pos = pos.minus(o->box.size.div(2));
	return o;
}

template <class TWidget>
TWidget *createLabelCentered(const rack::Vec &pos, const std::string &text) {
	TWidget* o = new TWidget(text);
	o->box.pos = pos;
	o->box.pos = pos.minus(o->box.size.div(2));
	return o;
}

}}
