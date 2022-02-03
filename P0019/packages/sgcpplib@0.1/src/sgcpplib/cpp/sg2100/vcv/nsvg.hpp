#ifndef SG2100_VCV_NSVG_H
#define SG2100_VCV_NSVG_H

#include <memory>
#include <rack.hpp>
#include <limits>

namespace sg2100 { namespace vcv { namespace nsvg {

/** NSVG actually likes numbers to be ABGR */
constexpr uint32_t encodeArgbBytes(uint8_t a, uint8_t r, uint8_t g, uint8_t b) {
	return ((unsigned int)r) | ((unsigned int)g << 8) | ((unsigned int)b << 16) | ((unsigned int)a << 24);
}

constexpr uint32_t encodeArgb(uint32_t argb) {
	return encodeArgbBytes(
		argb >> 24,
		argb >> 16,
		argb >>  8,
		argb >>  0
	);
}

uint8_t encodeColorComponent(float value);
uint32_t encodeArgbFloats(float a, float r, float g, float b);
			
class PathBuilder {
protected:
	std::vector<float> pointData;
public:
	PathBuilder(float x0, float y0) {
		this->addPoint(x0, y0);
	}
protected:
	void addPoint(float x, float y) {
		this->pointData.push_back(x);
		this->pointData.push_back(y);
	}
public:
	void lineTo(float x, float y) {
		float px = this->pointData[this->pointData.size()-2];
		float py = this->pointData[this->pointData.size()-1];
		float dx = x - px;
		float dy = y - py;
		this->addPoint(px + dx/3.0f, py + dy/3.0f);
		this->addPoint( x - dx/3.0f,  y - dy/3.0f);
		this->addPoint( x          ,  y          );
	}
	void cubicBezTo(float cpx1, float cpy1, float cpx2, float cpy2, float x, float y) {
		this->addPoint(cpx1, cpy1);
		this->addPoint(cpx2, cpy2);
		this->addPoint(x, y);		
	}
	/** Return a newly-allocated float[] of teh points */
	float *toPointData() const {
		float *pointArray = new float[this->pointData.size()];
		DEBUG("Copying %zu floats of point data", this->pointData.size());
		std::copy(this->pointData.begin(), this->pointData.end(), pointArray);
		return pointArray;
	}
	NSVGpath *toNsvgPath() {
		NSVGpath *path = new NSVGpath();
		size_t coordCount = this->pointData.size();
		path->pts = this->toPointData();
		path->npts = coordCount / 2;
		path->closed = true; // Well, not necessarily?
		path->next = nullptr;
		
		path->bounds[0] = std::numeric_limits<float>::infinity();
		path->bounds[1] = std::numeric_limits<float>::infinity();
		path->bounds[2] = -std::numeric_limits<float>::infinity();
		path->bounds[3] = -std::numeric_limits<float>::infinity();
		for( size_t p=0; p<coordCount; p += 2 ) {
			float px = path->pts[p+0];
			float py = path->pts[p+1];
			path->bounds[0] = std::min( path->bounds[0], px );
			path->bounds[1] = std::min( path->bounds[1], py );
			path->bounds[2] = std::max( path->bounds[2], px );
			path->bounds[3] = std::max( path->bounds[3], py );
		}

		DEBUG("RetuShape with %d points; path bounds: %f,%f,%f,%f", path->npts, path->bounds[0], path->bounds[1], path->bounds[2], path->bounds[3]);

		return path;
	}
};

}}}



namespace sg2100 { namespace vcv {

std::shared_ptr<rack::Svg> makeBlankPanelSvg(float width, float height, uint32_t argbColor);

}}

#endif
