#include <sg2100/vcv/nsvg.hpp>
#include <rack.hpp>

uint8_t sg2100::vcv::nsvg::encodeColorComponent(float value) {
	int v = std::round(value * 255);
	return (uint8_t)std::max(0, std::min(v, 255));
}

uint32_t sg2100::vcv::nsvg::encodeArgb(float a, float r, float g, float b) {
	return argb(encodeColorComponent(a), encodeColorComponent(r), encodeColorComponent(g), encodeColorComponent(b));
}


std::shared_ptr<rack::Svg> sg2100::vcv::makeBlankPanelSvg(float width, float height, uint32_t argbColor) {
	float opacity = ((argbColor >> 24) & 0xFF) / 255.0f;

	NSVGshape *shape;
	if( opacity > 0 ) {
		sg2100::vcv::nsvg::PathBuilder pb(0, 0);
		pb.lineTo(width, 0     );
		pb.lineTo(width, height);
		pb.lineTo(    0, height);
		pb.lineTo(    0, 0     );
		
		NSVGpath *path = pb.toNsvgPath();
		
		shape = new NSVGshape();
		//memset(shape, 0, sizeof(NSVGshape));
		shape->fill.type = NSVG_PAINT_COLOR;
		shape->fill.color = argbColor;
		shape->fillRule = NSVG_FILLRULE_NONZERO;
		shape->flags = NSVG_FLAGS_VISIBLE;
		shape->opacity = opacity;
		shape->bounds[0] = 0;
		shape->bounds[1] = 0;
		shape->bounds[2] = width;
		shape->bounds[3] = height;
		shape->paths = path;
	} else {
		shape = nullptr;
	}
	
	NSVGimage *image = new NSVGimage();
	image->width = width;
	image->height = height;
	image->shapes = shape;
	
	rack::Svg *svg = new rack::Svg;
	svg->handle = image;
	return std::shared_ptr<rack::Svg>(svg);
}
