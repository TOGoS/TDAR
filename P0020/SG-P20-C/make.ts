import Builder, {BuildContext, BuildRule} from '../src/sgp20-utils/deno/Builder.ts';
import { PrefixLogger } from '../src/sgp20-utils/deno/Logger.ts';
import { mkParentDirs } from '../src/sgp20-utils/deno/FSUtil.ts';
import { FilePath } from 'SGP0019PACKAGES/tdtypes@0.1/synx.ts';
import { runCmdAndRequireSuccess } from 'SGP0019PACKAGES/sgutils@0.1/cmdutil.ts';
import { vcvPluginBuildRules, VCV_MINGW_PACKAGE_LIST } from 'SGP0019PACKAGES/sgutils@0.1/build/vcvpluginbuild.ts';
import { createDatastoreFromEnv, createDemoResolverFromEnv } from 'SGP0019PACKAGES/sgutils@0.1/activetool.ts';
import { Checkouter } from 'SGP0019PACKAGES/tdccu@0.1/checkout.ts';

const logger = new PrefixLogger("SG-P20-C Builder:", console);

const DATASTORE_PROMISE = createDatastoreFromEnv(Deno.env); 
const RESOLVER_PROMISE = createDemoResolverFromEnv(Deno.env, {
	datastorePromise: DATASTORE_PROMISE
});
const CHECKOUTER_PROMISE = Promise.resolve(new Checkouter({
	datastorePromise: DATASTORE_PROMISE,
	name: "P0002 Checkouter",
}));


// Configuration of the plugin we are building

const PLUGIN_SLUG = "SG2100-P0020-C";
//const PLUGIN_VERSION = "2.0.2"; // TODO: Derive from xml and VCV Rack version; maybe ask synthgenerate to do it

const PLUGIN_DEFINITION_FILE = "SG-P20-C.xml";
const ADDITIONAL_SOURCE_DIRS = ["../../P0019/packages/sgcpplib@0.1/src/sgcpplib/cpp"];
const VCV_PLUGIN_SOURCES_DIR = "target/vcv-plugins";

//const SYNTHGENERATED_SOURCE_ARCHIVE_NAME = "target/SG-P20-C-vcv_plugin_source.tef";
const VCV_RACK_SDK_DIR = Deno.env.get("VCV_RACK_SDK_DIR");


interface RunOutputSpec {
	stdout: "inherit" | "piped" | "null" | number;
	stderr: "inherit" | "piped" | "null" | number;
}

const inheritOutputs : RunOutputSpec = {
	stderr: "inherit",
	stdout: "inherit",
}


////

function simpleSynthgenerateRule(xmlInputFile:FilePath) : BuildRule {
	return {
		targetType: "file",
		prereqs: [xmlInputFile],
		async invoke(ctx:BuildContext) {
			const synthgenerateExe = Deno.env.get("SYNTHGENERATE_EXE");
			if( synthgenerateExe == undefined ) throw new Error("SYNTHGENERATE_EXE not defined; can't run synthgenerate");
			await mkParentDirs(ctx.targetName);
			return runCmdAndRequireSuccess({
				cmd: [synthgenerateExe, "--output-format=tef", "-o", ctx.targetName, xmlInputFile]
			});
		}
	};
}

//// MinGW stuff

import { mingwCmd, mingwOptsFromEnv, mingwMaker, DOCMD_SH_TEXT } from 'SGP0019PACKAGES/sgutils@0.1/mingw/mod.ts';

const mingwOpts = mingwOptsFromEnv(Deno.env, {doCmdSh: "./docmd.sh"});
const rawMingwMaker = mingwMaker({
	env: {
		"RACK_DIR": VCV_RACK_SDK_DIR ?? "please set VCV_RACK_SDK_DIR lol",
	},
	...mingwOpts,
	...inheritOutputs,
});
function mingwMake(dir:string, targetNames:string[], ctx:BuildContext) {
	return ctx.builder.build("docmd.sh", ctx).then(() => rawMingwMaker(dir, targetNames, ctx) );
}

const buildRules : {[k:string]: BuildRule} = {
	//[SYNTHGENERATED_SOURCE_ARCHIVE_NAME]: simpleSynthgenerateRule(PLUGIN_DEFINITION_FILE),
	...vcvPluginBuildRules({
		collectableSourceDirs: ADDITIONAL_SOURCE_DIRS,
		pluginDefinitionFile: PLUGIN_DEFINITION_FILE,
		pluginPackageSlug: PLUGIN_SLUG,
		pluginSlug: PLUGIN_SLUG,
		vcvPluginSourcesDir: VCV_PLUGIN_SOURCES_DIR,
		resolverPromise: RESOLVER_PROMISE,
		checkouterPromise: CHECKOUTER_PROMISE,
		vcvPluginMaker: mingwMake
	}),
	"docmd.sh": {
		targetType: "file",
		async invoke(ctx:BuildContext) : Promise<void> {
			console.log("Attempting to generate "+ctx.targetName+"...");
			await Deno.writeTextFile(ctx.targetName, DOCMD_SH_TEXT);
			console.log(ctx.targetName+" built");
		}
	},
	"install-mingw-vcv-dev-packages": {
		description: `Install dependencies needed by the VCV Rack plugin compiler\nwithin MinGW (using pacman)`,
		targetType: "phony",
		invoke() : Promise<void> {
			return runCmdAndRequireSuccess({
				cmd: mingwCmd(["pacman","-Su",...VCV_MINGW_PACKAGE_LIST], mingwOpts),
				...inheritOutputs
			});
		}
	},
	"clear-local-storage": {
		targetType: "phony",
		invoke() : Promise<void> {
			localStorage.clear();
			return Promise.resolve();
		}
	},
	"dump-local-storage": {
		targetType: "phony",
		description: "Print local storage contents to the console",
		invoke() : Promise<void> {
			console.log("location:", globalThis.location);
			console.log(localStorage);
			return Promise.resolve();
		}
	},
	"clean": {
		targetType: "phony",
		cmd: ["git","clean","-ffdx","."],
		// You may also want to clear-local-storage!
	},
};

const builder = new Builder({
	rules: buildRules,
	logger,
	defaultTargetNames: Object.keys(buildRules).filter(targetName => /\/install$/.exec(targetName) != null),
	//defaultTargetNames: [`target/SG-P20-C-${PLUGIN_VERSION}-win.vcvplugin`]
	buildScriptName: "make.ts",
});

if( import.meta.main ) {
   builder.processCommandLine(Deno.args).then(Deno.exit);
}
