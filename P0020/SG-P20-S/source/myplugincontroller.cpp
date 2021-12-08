//------------------------------------------------------------------------
// Copyright(c) 2021 SynthGen, LLC.
//------------------------------------------------------------------------

#include "myplugincontroller.h"
#include "myplugincids.h"
#include "mypluginparamids.h"
// TODO: These should be #include <whatevers>
#include "pluginterfaces/base/ustring.h"	// for UString128
#include "public.sdk/source/vst/vstparameters.h"
#include "vstgui/plugin-bindings/vst3editor.h"

using namespace Steinberg;

SG_PLUGIN_NAMESPACE_OPEN

// GainParameter stolen directly from AGain
class GainParameter : public Vst::Parameter
{
public:
	GainParameter(int32 flags, int32 id);

	void toString(Vst::ParamValue normValue, Vst::String128 string) const SMTG_OVERRIDE;
	bool fromString(const Vst::TChar *string, Vst::ParamValue& normValue) const SMTG_OVERRIDE;
};

//------------------------------------------------------------------------
// GainParameter Implementation
//------------------------------------------------------------------------
GainParameter::GainParameter(int32 flags, int32 id)
{
	Steinberg::UString(info.title, USTRINGSIZE(info.title)).assign(USTRING("Gain"));
	Steinberg::UString(info.units, USTRINGSIZE(info.units)).assign(USTRING("dB"));

	info.flags = flags;
	info.id = id;
	info.stepCount = 0;
	info.defaultNormalizedValue = 0.5f;
	info.unitId = 0;
}

//------------------------------------------------------------------------
void GainParameter::toString(Vst::ParamValue normValue, Vst::String128 string) const
{
	char text[32];
	if(normValue > 0.0001)
	{
		sprintf(text, "%.2f", 20 * log10f((float)normValue));
	}
	else
	{
		strcpy(text, "-oo");
	}

	Steinberg::UString(string, 128).fromAscii(text);
}

//------------------------------------------------------------------------
bool GainParameter::fromString(const Vst::TChar *string, Vst::ParamValue& normValue) const
{
	String wrapper((Vst::TChar*)string); // don't know buffer size here!
	double tmp = 0.0;
	if(wrapper.scanFloat(tmp))
	{
		// allow only values between -oo and 0dB
		if(tmp > 0.0)
		{
			tmp = -tmp;
		}

		normValue = expf(logf(10.f) *(float)tmp / 20.f);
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
	if(result != kResultOk)
	{
		return result;
	}

	auto *gainParam = new GainParameter(Vst::ParameterInfo::kCanAutomate, PARAM_GAIN);
	gainParam->setNormalized(0.5f); // To match the processor's default
	parameters.addParameter(gainParam);

	// Here you could register some parameters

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
