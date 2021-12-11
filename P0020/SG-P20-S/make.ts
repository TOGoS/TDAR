import Builder, {BuildContext, BuildError} from '../src/sgp20-utils/deno/Builder.ts';
import {PrefixLogger} from '../src/sgp20-utils/deno/Logger.ts';

interface RectangleSize<N> {
	width: N;
	height: N;
}

function requireEnv(name:string, example?:string) : string {
	const v = Deno.env.get(name);
	if( v === undefined) throw new Error(`Please set ${name}${example ? `, e.g. to "${example}"` : ''}`);
	return v;
}

const logger = new PrefixLogger("SG-P20-S builder:", console);

const VST3_SDK_DIR = requireEnv("VST3_SDK_DIR");
const VST3_CMAKE_COMPILER = requireEnv("VST3_CMAKE_COMPILER", "Visual Studio 16 2019");

// Copied from SG-P20-R/make.ts.  TODO: Consolidate
const BATIK_RASTERIZER_EXE = Deno.env.get("BATIK_EXE");
const BATIK_RASTERIZER_JAR = Deno.env.get("BATIK_RASTERIZER_JAR") ?? "(please set BATIK_RASTERIZER_JAR)";
const JAVA_EXE = Deno.env.get("JAVA_EXE") ?? "java";
const BATIK_RASTERIZER_CMD : string[] = BATIK_RASTERIZER_EXE ? [BATIK_RASTERIZER_EXE] : [JAVA_EXE, "-jar", BATIK_RASTERIZER_JAR];

function svgToPngCmd(svgFile:string, pngFile:string, targetSize:RectangleSize<number>) {
	return [...BATIK_RASTERIZER_CMD,svgFile,"-w",""+targetSize.width,"-h",""+targetSize.height,"-d",pngFile];
}


const buildDir = "build64";
// Win32 for 32-bit, x64 for 64-bit (but also Windows)
const cmakeArch = "x64";
// TODO: Build all architectures!!!  And combine them in the .vst3 dir.
const pluginName = "SGP20S";

const cmakeGenerateResult = `${buildDir}/CMakeCache.txt`
const vst3Target = `${buildDir}/VST3/Debug/${pluginName}.vst3`;

const builder = new Builder({
	logger,
	rules: {
		[cmakeGenerateResult]: {
			prereqs: ["CMakeLists.txt", "source"],
			cmd: ["cmake","-G",VST3_CMAKE_COMPILER,"-A",cmakeArch,"-D",`VST3_SDK_DIR=${VST3_SDK_DIR}`,"-D","SMTG_CREATE_PLUGIN_LINK=0","-S",".","-B",buildDir]
		},
		"../SG-P20-R/src/gen/svg/knob.svg": {
			targetType: "file",
			invoke(ctx:BuildContext) {
				throw new BuildError(`${ctx.targetName} must be built separately because this build rule is a cheat`, ctx.buildRuleTrace);
			}
		},
		"resource/knob45.png": {
			prereqs: ["../SG-P20-R/src/gen/svg/knob.svg", "make.ts"],
			// Let's say uhh, 72px = 1inch.
			cmd: svgToPngCmd("tdb:prereq", "tdb:target", {width: 72, height: 72 * 64}),
		},
		[vst3Target]: {
			targetType: "phony", // Let CMake figure it out!
			prereqs: [cmakeGenerateResult, "resource/knob45.png"],
			cmd: ["cmake","--build",buildDir]
		},
	},
	defaultTargetNames: [vst3Target]
});
builder.processCommandLine(Deno.args).then(Deno.exit);
