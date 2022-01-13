#include <rack.hpp>
#include <string>

using namespace rack;

namespace sg2100 { namespace vcv {

template <typename TModule, typename TModuleWidget>
rack::plugin::Model* createVcvModel(const std::string &slug, const typename TModule::ConstructionParams &moduleParams, const typename TModuleWidget::ConstructionParams &widgetParams) {
	struct TModel : rack::plugin::Model {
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
		app::ModuleWidget* createModuleWidget(rack::engine::Module* m) override {
			TModule* tm = NULL;
			if (m) {
				assert(m->model == this);
				tm = dynamic_cast<TModule*>(m);
			}
			app::ModuleWidget* mw = new TModuleWidget(tm, widgetParams);
			assert(mw->module == m);
			mw->setModel(this);
			return mw;
		}
	};

	plugin::Model* o = new TModel(slug, moduleParams, widgetParams);
	o->slug = slug;
	return o;
}

}}
