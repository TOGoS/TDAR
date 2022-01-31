#include <rack.hpp>

namespace sg2100 { namespace vcv {

struct PortFrame : rack::TransparentWidget {
	NVGcolor bgColor;
	std::string labelText;
	NVGcolor labelTextColor;

	static NVGcolor defaultInBgColor() {
		return nvgRGBA(0x00, 0x00, 0x00, 0x00);
	}
	static NVGcolor defaultInTextColor() {
		return nvgRGBA(0x00, 0x00, 0x00, 0xff);
	}
	static NVGcolor defaultOutBgColor() {
		return nvgRGBA(0x21, 0x21, 0x21, 0xff);
	}
	static NVGcolor defaultOutTextColor() {
		return nvgRGBA(0xe6, 0xe6, 0xe6, 0xff);
	}
	
	PortFrame(NVGcolor bgColor, const std::string &labelText, const NVGcolor labelTextColor)
		: bgColor(bgColor)
		, labelText(labelText), labelTextColor(labelTextColor)
	{
		this->box.size = rack::math::Vec(30, 50);
	}

	void draw(const DrawArgs &args) override {
		if( bgColor.a != 0 ) {
			nvgBeginPath(args.vg);
			nvgRoundedRect(args.vg, 0.5, 0.5, 29, 40, 3); // Attempt to match Grayscale components
			nvgFillColor(args.vg, bgColor);
			nvgFill(args.vg);
		}

		if( !labelText.empty() ) {
			std::shared_ptr<rack::Font> font = APP->window->loadFont(rack::asset::system("res/fonts/Nunito-Bold.ttf"));
			if( font ) {
				nvgFontSize(args.vg, 8);
				nvgFontFaceId(args.vg, font->handle);
				nvgTextLetterSpacing(args.vg, 1);
				
				nvgBeginPath(args.vg);
				nvgTextAlign(args.vg, NVG_ALIGN_CENTER|NVG_ALIGN_MIDDLE);
				nvgFillColor(args.vg, labelTextColor);
				
				nvgText(args.vg, 15, 7, labelText.c_str(), nullptr);
			}
		}
	}
};

struct InputFrame : public PortFrame {
	InputFrame(const std::string &text)
		: PortFrame(PortFrame::defaultInBgColor(),
						text,
						PortFrame::defaultInTextColor())
	{}
};

struct OutputFrame : public PortFrame {
	OutputFrame(const std::string &text)
		: PortFrame(PortFrame::defaultOutBgColor(),
						text,
						PortFrame::defaultOutTextColor())
	{}
};

}}
