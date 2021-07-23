#include <cmath>
#include <rack.hpp>
#include "sg2100/createvcvmodel.hpp"
#include "sg2100/Oversampler.hpp"
#include "sg2100/ValueNode.hpp"

using namespace rack;

//// Models

// (plugin template has none)

//// Plugin


// This looks unnecessary, but isn't!
// It get referenced from outside somewhere.

Plugin *pluginInstance;

void init(Plugin* p) {
	pluginInstance = p;

	// Add modules here

	// (plugin template has no models)

	// Any other plugin initialization may go here.
	// As an alternative, consider lazy-loading assets and lookup tables when your module is created to reduce startup times of Rack.
}
