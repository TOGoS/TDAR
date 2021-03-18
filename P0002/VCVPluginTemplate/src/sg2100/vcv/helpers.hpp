namespace sg2100 { namespace vcv {

template <class TWidget>
TWidget *centerWidget(const Vec &pos, TWidget *o) {
	o->box.pos = pos.minus(o->box.size.div(2));
	return o;
}

}}
