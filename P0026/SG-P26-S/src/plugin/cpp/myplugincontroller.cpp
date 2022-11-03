//------------------------------------------------------------------------
// Copyright(c) 2021 SynthGen, LLC.
//------------------------------------------------------------------------

#include "myplugincontroller.h"
#include "myplugincids.h"
#include "paraminfo.h"
// TODO: These should be #include <whatevers>
#include "pluginterfaces/base/ustring.h"	// for UString128
#include "pluginterfaces/base/fplatform.h"	// for PLUGIN_API...
#include "public.sdk/source/vst/vstparameters.h"
#include "vstgui/plugin-bindings/vst3editor.h"
#include "GainParameter.hpp"
#include "OctfreqParameter.hpp"
#include "version.h"

using namespace Steinberg;

SG_PLUGIN_NAMESPACE_OPEN

// A parameter that controls an octave value, which is presented as a frequency
class RawParameter : public Steinberg::Vst::Parameter
{
	double rootFrequency = 440;
public:
	RawParameter(int32_t flags, int32_t id, const char* title, const char* unitName);

	void toString(Steinberg::Vst::ParamValue normValue, Steinberg::Vst::String128 string) const SMTG_OVERRIDE;
	bool fromString(const Steinberg::Vst::TChar* string, Steinberg::Vst::ParamValue& normValue) const SMTG_OVERRIDE;
};

RawParameter::RawParameter(int32_t flags, int32_t id, const char *title, const char *unitName)
{
	Steinberg::UString(info.title, USTRINGSIZE(info.title)).assign(USTRING(title));
	Steinberg::UString(info.units, USTRINGSIZE(info.units)).assign(USTRING(unitName));

	info.flags = flags;
	info.id = id;
	info.stepCount = 0;
	info.defaultNormalizedValue = 0.5f;
	info.unitId = 0;
}

void RawParameter::toString(Vst::ParamValue normValue, Vst::String128 string) const
{
	char text[32];
	sprintf(text, "%.4f", normValue);
	Steinberg::UString(string, 128).fromAscii(text);
}

bool RawParameter::fromString(const Vst::TChar* string, Vst::ParamValue& normValue) const
{
	Steinberg::String wrapper((Vst::TChar*)string); // don't know buffer size here!
	double tmp = 0.0;
	if (wrapper.scanFloat(tmp)) {
		normValue = tmp;
		return true;
	}
	return false;
}


//------------------------------------------------------------------------
// SG_PLUGIN_CONTROLLER_CLASS_NAME Implementation
//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_CONTROLLER_CLASS_NAME::initialize(FUnknown* context)
{
	// Here the Plug-in will be instanciated

	//---do not forget to call parent ------
	tresult result = Vst::EditControllerEx1::initialize(context);
	if(result != kResultOk) return result;

	auto *intensityParam = new RawParameter(Vst::ParameterInfo::kCanAutomate, PARAM_INTENSITY, "Intensity", "");
	intensityParam->setNormalized(0.5f); // To match the processor's default
	parameters.addParameter(intensityParam);

	auto * releaseTimeParam = new RawParameter(Vst::ParameterInfo::kCanAutomate, PARAM_RELEASE_TIME, "Release Time", "");
	releaseTimeParam->setNormalized(0.5f); // To match the processor's default
	parameters.addParameter(releaseTimeParam);

	return result;
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_CONTROLLER_CLASS_NAME::terminate()
{
	// Here the Plug-in will be de-instanciated, last possibility to remove some memory!

	//---do not forget to call parent ------
	return Vst::EditControllerEx1::terminate();
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_CONTROLLER_CLASS_NAME::setComponentState(IBStream* state)
{
	// Here you get the state of the component (Processor part)
	if(!state)
		return kResultFalse;

	return kResultOk;
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_CONTROLLER_CLASS_NAME::setState(IBStream* state)
{
	// Here you get the state of the controller

	return kResultTrue;
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_CONTROLLER_CLASS_NAME::getState(IBStream* state)
{
	// Here you are asked to deliver the state of the controller (if needed)
	// Note: the real state of your plug-in is saved in the processor

	return kResultTrue;
}

//------------------------------------------------------------------------
IPlugView* PLUGIN_API SG_PLUGIN_CONTROLLER_CLASS_NAME::createView(FIDString name)
{
	// Here the Host wants to open your editor (if you have one)
	if(FIDStringsEqual(name, Vst::ViewType::kEditor))
	{
		// create your editor here and return a IPlugView ptr of it
		auto* view = new VSTGUI::VST3Editor(this, "view", "myplugineditor.uidesc");
		return view;
	}
	return nullptr;
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_CONTROLLER_CLASS_NAME::setParamNormalized(Vst::ParamID tag, Vst::ParamValue value)
{
	// called by host to update your parameters
	tresult result = Vst::EditControllerEx1::setParamNormalized(tag, value);
	return result;
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_CONTROLLER_CLASS_NAME::getParamStringByValue(Vst::ParamID tag, Vst::ParamValue valueNormalized, Vst::String128 string)
{
	// called by host to get a string for given normalized value of a specific parameter
	// (without having to set the value!)
	return Vst::EditControllerEx1::getParamStringByValue(tag, valueNormalized, string);
}

//------------------------------------------------------------------------
tresult PLUGIN_API SG_PLUGIN_CONTROLLER_CLASS_NAME::getParamValueByString(Vst::ParamID tag, Vst::TChar *string, Vst::ParamValue& valueNormalized)
{
	// called by host to get a normalized value from a string representation of a specific parameter
	// (without having to set the value!)
	return Vst::EditControllerEx1::getParamValueByString(tag, string, valueNormalized);
}

//------------------------------------------------------------------------

SG_PLUGIN_NAMESPACE_CLOSE
