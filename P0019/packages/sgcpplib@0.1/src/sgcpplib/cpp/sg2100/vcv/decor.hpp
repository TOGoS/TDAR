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




struct Label : rack::TransparentWidget {
	std::string text;
	NVGcolor textColor;
	std::string fontName;
	float fontSize;

	Label(const std::string &text, const NVGcolor textColor, const char *fontName, float fontSize/*, const rack::math::Vec &boxSize*/)
		: text(text), textColor(textColor), fontName(fontName), fontSize(fontSize)
	{
		this->box.size = rack::math::Vec(0,0);
		//this->box.size = boxSize; // It'll overflow its bounds; this is fine!
	}

	void draw(const DrawArgs &args) override {
		if( !text.empty() ) {
			std::shared_ptr<rack::Font> font = APP->window->loadFont(rack::asset::system(this->fontName.c_str()));
			if( font ) {
				nvgFontSize(args.vg, this->fontSize);
				nvgFontFaceId(args.vg, font->handle);
				nvgTextLetterSpacing(args.vg, 1);
				
				nvgBeginPath(args.vg);
				nvgTextAlign(args.vg, NVG_ALIGN_CENTER|NVG_ALIGN_MIDDLE);
				nvgFillColor(args.vg, this->textColor);
				
				nvgText(args.vg, 0, 0, this->text.c_str(), nullptr);
			}
		}
	}
};

struct MediumLabel : public Label {
	MediumLabel(const std::string &text)
		: Label(text, nvgRGBA(0xFF, 0xFF, 0xFF, 0xE0), "res/fonts/Nunito-Bold.ttf", 16/*, rack::math::Vec(90,15)*/)
	{}
};

}}
