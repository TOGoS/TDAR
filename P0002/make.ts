import { copy } from "https://deno.land/std@0.119.0/streams/conversion.ts";
import Builder, { BuildContext, BuildRule } from 'https://deno.land/x/tdbuilder@0.5.10/Builder.ts';
import Logger from 'https://deno.land/x/tdbuilder@0.5.10/Logger.ts';
import { cpR, mkParentDirs } from 'https://deno.land/x/tdbuilder@0.5.10/FSUtil.ts';
import { removeFile as makeRemoved } from 'SGP0019PACKAGES/fsaction@0.1/removefile.ts';
import { uriToFilePath, filePathToExpression, functionCallExpression } from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';
import { ActiveResolver } from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';
import { prettyCmd } from 'SGP0019PACKAGES/sgutils@0.1/cmdutil.ts';
import { createDatastoreFromEnv, createDemoResolverFromEnv } from 'SGP0019PACKAGES/sgutils@0.1/activetool.ts';
import { mingwCmd as _mingwCmd, toMingwAbolutePath } from 'SGP0019PACKAGES/sgutils@0.1/mingw/mod.ts';
import { Checkouter, getHostFileSystem } from 'SGP0019PACKAGES/tdccu@0.1/checkout.ts';
import { Maker, vcvPluginBuildRules } from 'SGP0019PACKAGES/sgutils@0.1/build/vcvpluginbuild.ts';

// Steps:
// - create directory  -> source0
// - synthgenerate     -> source1
// - ccollect          -> source3
// - MinGW make
//   - output depends on arch, so figure that out!


const DATASTORE_PROMISE = createDatastoreFromEnv(Deno.env); 
const RESOLVER_PROMISE = createDemoResolverFromEnv(Deno.env, {
	datastorePromise: DATASTORE_PROMISE
});
const CHECKOUTER_PROMISE = Promise.resolve(new Checkouter({
	datastorePromise: DATASTORE_PROMISE,
	name: "P0002 Checkouter",
}));

export class PrefixLogger implements Logger {
	public constructor(protected prefix: string, protected parent:Logger) {}

	// deno-lint-ignore no-explicit-any
	public log(thing:any, ...stuff:any[]) {
		this.parent.log(this.prefix, thing, ...stuff);	
	}
	// deno-lint-ignore no-explicit-any
	public warn(thing:any, ...stuff:any[]) {
		this.parent.warn(this.prefix, thing, ...stuff);
	}
	// deno-lint-ignore no-explicit-any
	public error(thing:any, ...stuff:any[]) {
		this.parent.error(this.prefix, thing, ...stuff);
	}
}

type FilePath = string;

const mingwPackages = [
	"git", "wget", "make", "tar", "unzip", "zip", "mingw-w64-x86_64-gcc", "mingw-w64-x86_64-gdb", "mingw-w64-x86_64-cmake",
	"autoconf", "automake","mingw-w64-x86_64-libtool", "mingw-w64-x86_64-jq", "python"
];


//// Configuration

const selfDir = uriToFilePath(new URL('.', import.meta.url).toString());

// Configuration of tools, libraries

const JAVA_EXE = Deno.env.get("JAVA_EXE") ?? "java";
const MINGW_DIR = Deno.env.get("MINGW_DIR");
const VCV_RACK_SDK_DIR = Deno.env.get("VCV_RACK_SDK_DIR");
const AM_DECODER_JAR = selfDir+"/ext-lib/AlmostMultipartDecoder.jar";
const VCV_PLUGIN_SOURCE_TEMPLATE_DIR = selfDir + "/VCVPluginTemplate";
// Currently not used because the SynthGenerate active function does its own env-based configuration
const SYNTHGENERATE_EXE = Deno.env.get("SYNTHGENERATE_EXE") ?? selfDir+"/Generator/target/debug/synthgenerate.exe";
const ADDITIONAL_SOURCE_DIRS = ["../P0019/packages/sgcpplib@0.1/src/sgcpplib/cpp"];

// Configuration of the plugin we are building

const PLUGIN_PACKAGE_SLUG = "SimpleOsc";
const PLUGIN_DEFINITION_FILE = `${selfDir}/Devices/${PLUGIN_PACKAGE_SLUG}.xml`;
const PLUGIN_SLUG = "SG2100-P0002-SimpleOsc-Plugin"; // TODO: Derive from package am file
const VCV_PLUGIN_SOURCES_DIR = "target/vcv-plugins";


////

export function doCmd(opts:Deno.RunOptions & RunOutputSpec) : Promise<Deno.ProcessStatus> {
	const proc = Deno.run(opts);
   return proc.status().finally( () => { proc.close(); } )
}

// RunOutputSpec is here because I like to force the choice
// of where outputs should go to be explicit.
// Probably should do the same for input, or at least default to "null"

interface RunOutputSpec {
	stdout: "inherit" | "piped" | "null" | number;
	stderr: "inherit" | "piped" | "null" | number;
}

const inheritOutputs : RunOutputSpec = {
	stderr: "inherit",
	stdout: "inherit",
}

function cmdExitError(cmd:(string|URL)[], status:Deno.ProcessStatus) {
	return new Error(`\`${prettyCmd(cmd)}\` exited with status code ${status.code}`)
}

export function doCmdAndRequireSuccess(opts:Deno.RunOptions & RunOutputSpec) : Promise<void> {
	return doCmd(opts).then( status => {
		return status.code == 0 ? Promise.resolve() : Promise.reject(cmdExitError(opts.cmd, status));
	});
}

function mingwCmd(cmd:string[], opts:{env?: Record<string,string>}={}) {
	const mingwDir = MINGW_DIR;
	if( mingwDir == undefined ) {
		throw new Error("MINGW_DIR not set");
	}
	return _mingwCmd(cmd, {
		mingwDir,
		...opts
	});
}

function mingwMaker(opts:Omit<Deno.RunOptions,"cmd">&RunOutputSpec) : Maker {
	return async (dir:FilePath, targetNames:string[]) => {
		const mingwizedDir = await toMingwAbolutePath(dir);
		const cmd = mingwCmd(["make","-C",mingwizedDir,...targetNames]);
		console.log("mingwMaker: About to run "+prettyCmd(cmd));
		return doCmdAndRequireSuccess({
			cmd,
			...opts
		})
	}
}

function generateSubProjectTargets(subDir:FilePath, targetNames:string[]) : {[targetName:string]: BuildRule} {
	const results : {[targetName:string]: BuildRule} = {}
	for( const targetName of targetNames ) {
		results[subDir+'/'+targetName] = {
			targetType: "phony",
			invoke() {
				return doCmdAndRequireSuccess({
					cwd: subDir,
					cmd: [Deno.execPath(),"run","-A","make.ts",targetName],
					...inheritOutputs
				});
			}
		};
	}
	return results;
}

const buildRules : {[name:string]: BuildRule} = {
	...vcvPluginBuildRules({
		collectableSourceDirs: ADDITIONAL_SOURCE_DIRS,
		pluginDefinitionFile: PLUGIN_DEFINITION_FILE,
		pluginPackageSlug: PLUGIN_SLUG,
		pluginSlug: PLUGIN_SLUG,
		vcvPluginSourcesDir: VCV_PLUGIN_SOURCES_DIR,
		resolverPromise: RESOLVER_PROMISE,
		checkouterPromise: CHECKOUTER_PROMISE,
		amDecoderCmd: JAVA_EXE && AM_DECODER_JAR ? [JAVA_EXE, "-jar", AM_DECODER_JAR] : undefined,
		vcvPluginMaker: mingwMaker({
			env: {
				"RACK_DIR": VCV_RACK_SDK_DIR ?? "please set VCV_RACK_SDK_DIR lol",
			},
			...inheritOutputs,
		})
	}),
	"run-mingw-bash": {
		targetType: "phony",
		invoke() : Promise<void> {
			return doCmdAndRequireSuccess({
				cmd: mingwCmd(["/usr/bin/bash", "-l"]),
				...inheritOutputs
			});
		}
	},
	"install-mingw-packages": {
		targetType: "phony",
		invoke() : Promise<void> {
			return doCmdAndRequireSuccess({
				cmd: mingwCmd(["pacman","-Su",...mingwPackages]),
				...inheritOutputs
			});
		}
	},
	"dump-mingw-info": {
		targetType: "phony",
		prereqs: [],
		async invoke() : Promise<void> {
			await doCmdAndRequireSuccess({cmd: mingwCmd(["bash","-c",'echo pwd="$(pwd)"; echo PATH="$PATH"']), ...inheritOutputs});
			await doCmdAndRequireSuccess({cmd: mingwCmd(["env"]), ...inheritOutputs});
		}
	},
	...generateSubProjectTargets("Generator", ["build", "rustfmt+build", "test"]),
}


if( import.meta.main ) {
	const builder = new Builder({
		logger: new PrefixLogger("SG-P2 builder:", console),
		rules: buildRules,
		globalPrerequisiteNames: ["make.ts"],
		defaultTargetNames: Object.keys(buildRules).filter(targetName => /\/install$/.exec(targetName) != null),
	});
	
	Deno.exit(await builder.processCommandLine(Deno.args));
}
