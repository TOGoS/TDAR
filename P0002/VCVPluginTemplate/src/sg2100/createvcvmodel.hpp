#include <rack.hpp>
#include <string>

using namespace rack;

namespace sg2100 {

template <typename TModule, typename TModuleWidget>
plugin::Model* createVcvModel(const std::string &slug, const typename TModule::ConstructionParams &moduleParams, const typename TModuleWidget::ConstructionParams &widgetParams) {
	struct TModel : plugin::Model {
		const typename TModule::ConstructionParams moduleParams;
		const typename TModuleWidget::ConstructionParams widgetParams;
		TModel(
			const std::string &slug,
			const typename TModule::ConstructionParams &moduleParams,
			const typename TModuleWidget::ConstructionParams &widgetParams
		) : moduleParams(moduleParams), widgetParams(widgetParams) {
			this->slug = slug;
		}
		engine::Module* createModule() override {
			engine::Module* m = new TModule(moduleParams);
			m->model = this;
			return m;
		}
		app::ModuleWidget* createModuleWidget() override {
			TModule* m = new TModule(moduleParams);
			m->engine::Module::model = this;
			app::ModuleWidget* mw = new TModuleWidget(m, widgetParams);
			mw->model = this;
			return mw;
		}
		app::ModuleWidget* createModuleWidgetNull() override {
			app::ModuleWidget* mw = new TModuleWidget(nullptr, widgetParams);
			mw->model = this;
			return mw;
		}
	};

	plugin::Model* o = new TModel(slug, moduleParams, widgetParams);
	o->slug = slug;
	return o;
}

}
