import { copy } from "https://deno.land/std@0.119.0/streams/conversion.ts";
import Builder, { BuildContext, BuildRule } from 'https://deno.land/x/tdbuilder@0.5.10/Builder.ts';
import Logger from 'https://deno.land/x/tdbuilder@0.5.10/Logger.ts';
import { cpR, mkParentDirs } from 'https://deno.land/x/tdbuilder@0.5.10/FSUtil.ts';
import { removeFile as makeRemoved } from 'SGP0019PACKAGES/fsaction@0.1/removefile.ts';
import { uriToFilePath, filePathToExpression, functionCallExpression } from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';
import { prettyCmd } from 'SGP0019PACKAGES/sgutils@0.1/cmdutil.ts';
import { createDatastoreFromEnv, createDemoResolverFromEnv } from 'SGP0019PACKAGES/sgutils@0.1/activetool.ts';
import { Checkouter, getHostFileSystem } from 'SGP0019PACKAGES/tdccu@0.1/checkout.ts';
import LazyPromise from 'SGP0019PACKAGES/sgutils@0.1/LazyPromise.ts';

const DATASTORE_PROMISE = createDatastoreFromEnv(Deno.env); 
const RESOLVER_PROMISE = createDemoResolverFromEnv(Deno.env, {
	datastorePromise: DATASTORE_PROMISE
});
const CHECKOUTER = new Checkouter({
	datastorePromise: DATASTORE_PROMISE,
	name: "P0002 Checkouter",
});
// Where would this be defined goodly?
const HOST_FILESYSTEM = getHostFileSystem(Deno.env);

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

//// MinGW functions

interface MinGWCmdOpts {
	env?: {[k:string]: string};
}

function mingwCmd(cmd:string[], opts:MinGWCmdOpts={} ) {
	if( MINGW_DIR == undefined ) {
		throw new Error("MINGW_DIR not set");
	}
	const envArgs : string[] = [];
	for( const k in opts.env ) {
		envArgs.push(`${k}=${opts.env[k]}`);
	}

	return [`${MINGW_DIR}/usr/bin/env.exe`, ...envArgs, "MSYSTEM=MINGW64", "./docmd.sh", ...cmd];
}

function toMingwPath(path:string) {
	return path.replaceAll("\\","/");
}
function toMingwAbolutePath(path:string) : Promise<string> {
	return Deno.realPath(path).then(toMingwPath);
}

////

const mingwPackages = [
	"git", "wget", "make", "tar", "unzip", "zip", "mingw-w64-x86_64-gcc", "mingw-w64-x86_64-gdb", "mingw-w64-x86_64-cmake",
	"autoconf", "automake","mingw-w64-x86_64-libtool", "mingw-w64-x86_64-jq", "python"
];

//// Configuration

const selfDir = uriToFilePath(new URL('.', import.meta.url).toString());

const JAVA_EXE = Deno.env.get("JAVA_EXE") ?? "java";
const MINGW_DIR = Deno.env.get("MINGW_DIR");
const VCV_RACK_SDK_DIR = Deno.env.get("VCV_RACK_SDK_DIR");
const AM_DECODER_JAR = selfDir+"/ext-lib/AlmostMultipartDecoder.jar";
const VCV_PLUGIN_TEMPLATE_DIR = selfDir + "/VCVPluginTemplate";
const SYNTHGENERATE_EXE = Deno.env.get("SYNTHGENERATE_EXE") ?? selfDir+"/Generator/target/debug/synthgenerate.exe";
const ADDITIONAL_SOURCE_DIRS = ["../P0019/packages/sgcpplib@0.1/src/sgcpplib/cpp"];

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


async function buildVcvRackPlugin(pluginDir:FilePath, vcvSdkDir:FilePath) : Promise<void> {
	const pluginMingwDir = await toMingwAbolutePath(pluginDir);
	const cmd = mingwCmd(['make','-C',pluginMingwDir,'install'], {
		env: {
			RACK_DIR: vcvSdkDir
		}
	});
	return doCmdAndRequireSuccess({cmd, ...inheritOutputs});
}

async function generatePluginDir(pluginDir:string) : Promise<void> {
	const dirCheckRegex = /^.*\/vcv-plugins\/([^\/]+)$/;
	if( dirCheckRegex.exec(pluginDir) == null ) {
		throw new Error(`Refusing to rm -rf '${pluginDir}' because that path does not look quite as I expect`);
	}
	await makeRemoved(pluginDir, {recursive:true});
	await cpR(VCV_PLUGIN_TEMPLATE_DIR, pluginDir);
}

const vcvPluginsDir = "target/vcv-plugins";

async function extractAm(amFile:string, mapping:Record<string,string>) : Promise<void> {
	const extractArgs : string[] = [];
	for( const outPath in mapping ) {
		extractArgs.push(`--extract:${outPath}=${mapping[outPath]}`);
	}

	const amStream = await Deno.open(amFile, { read: true });
	try {
		const proc = Deno.run({
			cmd: [JAVA_EXE, "-jar", AM_DECODER_JAR, ...extractArgs],
			stdin: "piped"
		});
		try {
			await copy(amStream, proc.stdin);
			proc.stdin.close();
			await proc.status();
		} finally {
			proc.close();
		}
	} finally {
		amStream.close();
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

const vcvPluginTemplateDir = `${selfDir}/VCVPluginTemplate`;
const pluginName = "SG2100-P0002-SimpleOsc-Plugin"; // TODO: Derive from package am file
const pluginPackageName = "SimpleOsc";
const pluginDir = `${vcvPluginsDir}/${pluginName}`;
const pluginPackageAmFile = `${vcvPluginsDir}/${pluginPackageName}.am`;
const pluginPackageTefFile = `${vcvPluginsDir}/${pluginPackageName}.tef`;
const pluginDefinitionFile = `${selfDir}/Devices/${pluginPackageName}.xml`;

import { CCollector, Collected } from '../P0019/src/sgutils/deno/ccollect.ts';

function ccollect(rootFiles:FilePath[], sourceDirs:FilePath[]) : Promise<Collected[]> {
	const cc = new CCollector();
	for( const sd of sourceDirs ) cc.addIncludeDir({
		collectAssociatedCpps: true,
		dir: sd,
	})
	const rootPathSet : Set<string> = new Set();
	for( const rf of rootFiles ) {
		rootPathSet.add(rf);
		cc.addRoot(rf);
	}
	cc.blacklist.push(/^rack\.hpp$/);
	cc.blacklist.push(/^[^\.]+$/); // std includes
	return cc.collect().then( collected => {
		return collected.filter(c => !rootPathSet.has(c.targetFile.fullPath))
	});
}

async function writeCcollected(collected:Collected[], headerDestDir:FilePath, sourceDestFile:FilePath) : Promise<void> {
	await mkParentDirs(sourceDestFile);
	const extLibCpp = await Deno.open(sourceDestFile, {createNew: true, write: true});
	try {
		for( const col of collected ) {
			if( col.disposition == "source" ) {
				const source = await Deno.open(col.targetFile.fullPath, {read:true});
				try {
					await copy(source, extLibCpp);
				} finally {
					source.close();
				}
			} else {
				const headerDestFile = headerDestDir + '/' + col.targetFile.relativePath;
				await mkParentDirs(headerDestFile);
				await Deno.copyFile(col.targetFile.fullPath, headerDestFile);
			}
		}
	} finally {
		extLibCpp.close();
	}
}

function makeGeneratedVcvSourceArchiveBuildRule(opts:{
	archiveFormat:"tef"|"am",
	pluginDefinitionFile: FilePath,
	synthgenerateExe: FilePath,
}) : BuildRule {
	return {
		targetType: "file",
		prereqs: [opts.pluginDefinitionFile, opts.synthgenerateExe],
		keepOnFailure: false,
		async invoke(ctx:BuildContext) {
			await makeRemoved(ctx.targetName);
			await (await RESOLVER_PROMISE).checkOutFile(
				functionCallExpression(
					"http://ns.nuke24.net/SynthGen2100/Functions/SynthGenerate",
					{
						"input": filePathToExpression(ctx.prereqNames[0]),
						"output-format": opts.archiveFormat,
					}
				), ctx.targetName
			);
		}
	}
}

const buildRules : {[name:string]: BuildRule} = {
	[pluginPackageAmFile]: makeGeneratedVcvSourceArchiveBuildRule({
		pluginDefinitionFile,
		synthgenerateExe: SYNTHGENERATE_EXE,
		archiveFormat: "am",
	}),
	[pluginPackageTefFile]: makeGeneratedVcvSourceArchiveBuildRule({
		pluginDefinitionFile,
		synthgenerateExe: SYNTHGENERATE_EXE,
		archiveFormat: "tef",
	}),
	[`${pluginDir}/.synthgenerated-via-am`]: {
		targetType: "file",
		keepOnFailure: false,
		prereqs: [vcvPluginTemplateDir, pluginPackageTefFile],
		async invoke(ctx:BuildContext) : Promise<void> {
			await Deno.remove(pluginDir, {recursive: true});
			await generatePluginDir(pluginDir);
			await extractAm(pluginPackageAmFile, {[pluginDir]: `vcv-plugins/${pluginName}`});
			await Deno.writeTextFile(ctx.targetName, "ok");
		}
	},
	[`${pluginDir}/.synthgenerated-via-tef`]: {
		targetType: "file",
		keepOnFailure: false,
		prereqs: [vcvPluginTemplateDir, pluginPackageTefFile],
		async invoke(ctx:BuildContext) : Promise<void> {
			await Deno.remove(pluginDir, {recursive: true});
			await generatePluginDir(pluginDir);
			await CHECKOUTER.checkoutFsObject({
				classRef: "http://ns.nuke24.net/TOGVM/Expression/Subject",
				encodingRef: "http://ns.nuke24.net/TOGVM/Encodings/TEFArchive",
				fragmentId: `vcv-plugins/${pluginName}`,
				sourceExpression: filePathToExpression(pluginPackageTefFile),
			}, HOST_FILESYSTEM, pluginDir, '/', {
				copyishMethodAlternatives: ["copy"] // 'link' is problematic!
			} )
			await Deno.writeTextFile(ctx.targetName, "ok");
		}
	},
	[`${pluginDir}/lib-include`]: { // Actually also `${pluginDir}/lib-src/libs.cpp`
		prereqs: [`${pluginDir}/src`, ...ADDITIONAL_SOURCE_DIRS],
		async invoke() : Promise<void> {
			await makeRemoved(`${pluginDir}/lib-include`, {recursive:true});
			await makeRemoved(`${pluginDir}/lib-src/libs.cpp`);
			const collected = await ccollect([`${pluginDir}/src/plugin.cpp`], ADDITIONAL_SOURCE_DIRS);
			writeCcollected(collected, `${pluginDir}/lib-include`, `${pluginDir}/lib-src/libs.cpp`);
		}
	},
	[`${pluginDir}/.ready-to-compile`]: {
		targetType: "file",
		keepOnFailure: false,
		prereqs: [`${pluginDir}/.synthgenerated-via-tef`, `${pluginDir}/lib-include`],
		invoke(ctx:BuildContext) {
			return Deno.writeTextFile(ctx.targetName, "ok");
		}
	},
	"run-mingw-bash": {
		invoke() : Promise<void> {
			return doCmdAndRequireSuccess({
				cmd: mingwCmd(["/usr/bin/bash", "-l"]),
				...inheritOutputs
			});
		}
	},
	[`${pluginDir}/install`]: {
		targetType: "phony",
		prereqs: [`${pluginDir}/.ready-to-compile`],
		invoke() : Promise<void> {
			if( VCV_RACK_SDK_DIR == undefined ) {
				throw new Error(`VCV_RACK_SDK_DIR not defined`);
			}
			return buildVcvRackPlugin(pluginDir, VCV_RACK_SDK_DIR);
		}
	},
	"install-mingw-packages": {
		invoke() : Promise<void> {
			return doCmdAndRequireSuccess({
				cmd: mingwCmd(["pacman","-Su",...mingwPackages]),
				...inheritOutputs
			});
		}
	},
	["dump-mingw-info"]: {
		targetType: "phony",
		prereqs: [pluginDir],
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
		defaultTargetNames: [`${pluginDir}/install`],
	});

	Deno.exit(await builder.processCommandLine(Deno.args));
}
