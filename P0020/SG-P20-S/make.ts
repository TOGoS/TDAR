import Builder, { BuildContext, BuildError, BuildRule } from '../src/sgp20-utils/deno/Builder.ts';
import * as fsutil from '../src/sgp20-utils/deno/FSUtil.ts';
import ComplexAmount, * as camt from 'SGP0019PACKAGES/tddims@0.1/ComplexAmount.ts';
import { PrefixLogger } from '../src/sgp20-utils/deno/Logger.ts';
import {
	SGVST_PIXEL,

	SurfaceColor, surfaceColorToSvgFillAttrs,
	
	decodeComplexSize,

	Rectangle, RectangleSize, Vector2D,

	WidgetFilmstripInfo, filmstripSize, filmstripSvg, knobSvg,

	xmlBlob, mkdirAndWriteFile, mkdirAndWriteXmlFile,

	P0020_SHADOW_COLOR,
	P0020_BACK_COLOR,
	P0020_FRONT_COLOR,
	P0020_FRONT_SUBPANEL_COLOR,
} from '../src/sgp20-utils/deno/panels.ts';
import Unit, { UnitTable } from 'SGP0019PACKAGES/tddims@0.1/Unit.ts';
import { INCH, distanceUnits, inches } from 'SGP0019PACKAGES/tddims@0.1/units.ts';
import PrettyXMLEmitter, { XMLElement } from '../../P0019/src/sgutils/deno/prettyxmlemitter.ts';

const SGP20S_PANEL_SIZE : RectangleSize<ComplexAmount> = {
	width: {"inch": {numerator: 6, denominator: 1}},
	height: {"inch": {numerator: 7, denominator: 2}},
}
function *togPanelScrewHolePositions(panelSize:RectangleSize<ComplexAmount>) : Generator<Vector2D<ComplexAmount>> {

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

const knobMinAngle = Math.PI * 2 * 3 / 8;
const knobMaxAngle = Math.PI * 2 * 9 / 8; 

const knobFilmstripInfo : WidgetFilmstripInfo = {
	frameCount: 64,
	minValue: knobMinAngle,
	maxValue: knobMaxAngle,
	frameSize: {
		width: {"inch": {numerator: 1, denominator: 1}},
		height: {"inch": {numerator: 1, denominator: 1}},
	}
}

function xmlFileGenerationRule(xmlGenerator:() => Promise<XMLElement>) : BuildRule {
	return {
		targetType: "file",
		prereqs: ["make.ts"],
		async invoke(ctx:BuildContext) : Promise<void> {
			return mkdirAndWriteXmlFile(ctx.targetName, await xmlGenerator());
		}
	}
}


class BuildRuleBuilder {
	rules: {[targetName:string]: BuildRule} = {};
	svgTargetNames: string[] = [];

	addSvgTarget(targetName:string, buildRule:BuildRule) {
		this.rules[targetName] = buildRule;
		this.svgTargetNames.push(targetName);
	}
	addRules(rules: {[targetName:string]: BuildRule}) {
		for( const r in rules ) {
			this.rules[r] = rules[r];
		}
	}
}

const brb = new BuildRuleBuilder();

const buildDir = "build64";
// Win32 for 32-bit, x64 for 64-bit (but also Windows)
const cmakeArch = "x64";
// TODO: Build all architectures!!!  And combine them in the .vst3 dir.
const pluginName = "SGP20S";

const cmakeGenerateResult = `${buildDir}/CMakeCache.txt`
const vst3Target = `${buildDir}/VST3/Debug/${pluginName}.vst3`;

brb.addSvgTarget("src/gen/svg/knob72.svg", xmlFileGenerationRule(() => filmstripSvg(knobFilmstripInfo, (angle, distanceUnit) => Promise.resolve(knobSvg(inches(0.75), angle, distanceUnit)), SGVST_PIXEL)));

brb.addRules({
	[cmakeGenerateResult]: {
		prereqs: ["CMakeLists.txt", "source"],
		cmd: ["cmake","-G",VST3_CMAKE_COMPILER,"-A",cmakeArch,"-D",`VST3_SDK_DIR=${VST3_SDK_DIR}`,"-D","SMTG_CREATE_PLUGIN_LINK=0","-S",".","-B",buildDir]
	},
	"resource/knob72.png": {
		prereqs: ["src/gen/svg/knob72.svg", "make.ts"],
		// Let's say uhh, 72px = 1inch.
		cmd: svgToPngCmd("tdb:prereq", "tdb:target", decodeComplexSize(filmstripSize(knobFilmstripInfo), SGVST_PIXEL))
	},
	[vst3Target]: {
		targetType: "phony", // Let CMake figure it out!
		prereqs: [cmakeGenerateResult, "resource/knob72.png"],
		cmd: ["cmake","--build",buildDir]
	},
});

const builder = new Builder({
	logger,
	rules: brb.rules,
	defaultTargetNames: [vst3Target]
});
builder.processCommandLine(Deno.args).then(Deno.exit);
