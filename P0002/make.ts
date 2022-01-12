import Builder, { BuildContext, BuildRule } from 'https://deno.land/x/tdbuilder@0.5.10/Builder.ts';
import Logger, { NULL_LOGGER } from 'https://deno.land/x/tdbuilder@0.5.10/Logger.ts';
import { cpR } from 'https://deno.land/x/tdbuilder@0.5.10/FSUtil.ts';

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

const selfDir = uriToFilePath(new URL('.', import.meta.url).toString());

const JAVA_EXE = Deno.env.get("JAVA_EXE") ?? "java";
const MINGW_DIR = Deno.env.get("MINGW_DIR");
const VCV_RACK_SDK_DIR = Deno.env.get("VCV_RACK_SDK_DIR");
const AM_DECODER_JAR = selfDir+"/ext-lib/AlmostMultipartDecoder.jar";

function mingwCmd_v1(cmd:string) {
	if( MINGW_DIR == undefined ) {
		throw new Error("MINGW_DIR not set");
	}

	return [`${MINGW_DIR}/usr/bin/env.exe`, `RACK_DIR=${VCV_RACK_SDK_DIR}`, "MSYSTEM=MINGW64", "/usr/bin/bash", "-l", "-c", cmd];
}

function mingwCmd(cmd:string[]) {
	if( MINGW_DIR == undefined ) {
		throw new Error("MINGW_DIR not set");
	}

	return [`${MINGW_DIR}/usr/bin/env.exe`, `RACK_DIR=${VCV_RACK_SDK_DIR}`, "MSYSTEM=MINGW64", ...cmd];
}

async function buildPlugin(pluginMingwDir:string) : Promise<void> {
	const cmd = mingwCmd(['make','-C',pluginMingwDir,'install']);

	const proc = Deno.run({cmd});
	await proc.status();
	proc.close();
}

/*
vcv_plugin_slugs=(SG2100-P0002-SimpleOsc-Plugin)

for vcv_plugin_slug in "${vcv_plugin_slugs[@]}" ; do
	 vcv_plugin_dir="$vcv_plugins_dir/$vcv_plugin_slug"
	 safer_rmrf "$vcv_plugin_dir"
	 cp -R "$template_plugin_dir" "$vcv_plugin_dir"
done

"$java_exe" -jar "$p0002_dir/ext-lib/AlmostMultipartDecoder.jar" --extract:"$vcv_plugins_dir"="vcv-plugins" <"$sg_out"

for vcv_plugin_slug in "${vcv_plugin_slugs[@]}" ; do
	 vcv_plugin_dir="$vcv_plugins_dir/$vcv_plugin_slug"
	 make -C "$vcv_plugin_dir" install
done\
*/

import { uriToFilePath } from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

async function generatePluginDir(pluginDir:string) : Promise<void> {
	const pluginTemplateDir = selfDir + "/VCVPluginTemplate";
	
	await cpR(pluginTemplateDir, pluginDir);
}

const vcvPluginsDir = "target/vcv-plugins";

import { copy } from "https://deno.land/std@0.119.0/streams/conversion.ts";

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

const SYNTHGENERATE_EXE = selfDir+"/Generator/target/debug/synthgenerate.exe";

const buildRules : {[name:string]: BuildRule} = {
	"target/vcv-plugins/SimpleOsc.am": {
		targetType: "file",
		async invoke(ctx:BuildContext) {
			const proc = Deno.run({
				cmd: [SYNTHGENERATE_EXE, selfDir+'/Devices/SimpleOsc.xml'],
				stdin: "null",
				stdout: "piped",
			});
			await Deno.remove(ctx.targetName).catch( err => err.name == "NotFound" ? undefined : Promise.reject(err));
			try {
				const amDestStream = await Deno.open(ctx.targetName, {
					write: true,
					createNew: true,
				});
				try {
					await copy(proc.stdout, amDestStream);
				} finally {
					amDestStream.close();
				}
			} finally {
				proc.close();
			}
		}
	},
	"target/vcv-plugins/SimpleOsc": {
		targetType: "directory",
		prereqs: ["target/vcv-plugins/SimpleOsc.am"],
		async invoke() : Promise<void> {
			await generatePluginDir(`${vcvPluginsDir}/SimpleOsc`);
			await extractAm(`${vcvPluginsDir}/SimpleOsc.am`, {[vcvPluginsDir]: "vcv-plugins"});
		}
	},
	"target/vcv-plugins/SimpleOsc/install": {
		targetType: "phony",
		prereqs: [`${vcvPluginsDir}/SimpleOsc`],
		invoke() {
			throw new Error("hurr durr something mingw");
		}
	}
}


if( import.meta.main ) {
	const builder = new Builder({
		logger: new PrefixLogger("SG-P2 builder:", console),
		rules: buildRules,
		globalPrerequisiteNames: ["make.ts"],
		defaultTargetNames: ["target/vcv-plugins/SimpleOsc/install"],
	});

	Deno.exit(await builder.processCommandLine(Deno.args));
}
