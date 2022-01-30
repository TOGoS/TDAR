#include <rack.hpp>

namespace sg2100 { namespace vcv {

struct Circle : rack::TransparentWidget {
	NVGcolor color;
	float radius;
	
	Circle(NVGcolor color, float radius)
		: color(color), radius(radius)
	{
		this->box.size = rack::math::Vec(radius*2, radius*2);
	}

	void draw(const DrawArgs &args) override {
		if( color.a != 0 ) {
			nvgBeginPath(args.vg);
			nvgCircle(args.vg, radius, radius, radius);
			nvgFillColor(args.vg, color);
			nvgFill(args.vg);
		}
	}
};

struct EuroRackPanelMountingHole : public Circle {
	EuroRackPanelMountingHole()
		: Circle(nvgRGBA(0x00, 0x00, 0x00, 0xff), 4) // 12 vcvpx ~= 4mm, but that's too big, so let's try 4vcvpx
	{}
};

}}
