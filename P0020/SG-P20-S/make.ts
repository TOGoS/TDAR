import Builder, {BuildContext, BuildFunction, BuildFunctionTransformer, BuildRule} from '../src/sgp20-utils/deno/Builder.ts';
import * as fsutil from '../src/sgp20-utils/deno/FSUtil.ts';
import Logger, {PrefixLogger, NULL_LOGGER} from '../src/sgp20-utils/deno/Logger.ts';

const logger = new PrefixLogger("SG-P20-S builder:", console);

function requireEnv(name:string, example?:string) : string {
	const v = Deno.env.get(name);
	if( v === undefined) throw new Error(`Please set ${name}${example ? `, e.g. to "${example}"` : ''}`);
	return v;
}

const VST3_SDK_DIR = requireEnv("VST3_SDK_DIR");
const VST3_CMAKE_COMPILER = requireEnv("VST3_SDK_DIR", "Visual Studio 16 2019");

const buildDir = "build64";
// Win32 for 32-bit, x64 for 64-bit (but also Windows)
const cmakeArch = "x64";
// TODO: Build all architectures!!!  And combine them in the .vst3 dir.
const pluginName = "SGP20S";

const vst3Target = `${buildDir}/VST3/Debug/${pluginName}.vst3`;

const builder = new Builder({
	logger,
	rules: {
		[buildDir]: {
			cmd: ["cmake","-S",".","-G",VST3_CMAKE_COMPILER,"-D",VST3_SDK_DIR,"-A",cmakeArch,"-D","SMTG_CREATE_PLUGIN_LINK=0","-B",buildDir]
		},
		[vst3Target]: {
			targetType: "phony",
			cmd: ["cmake","--build",buildDir]
		},
	},
	defaultTargetNames: [vst3Target]
});
builder.processCommandLine(Deno.args).then(Deno.exit);
