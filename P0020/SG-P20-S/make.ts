import Builder, { BuildContext, BuildError, BuildRule } from '../src/sgp20-utils/deno/Builder.ts';
import * as fsutil from '../src/sgp20-utils/deno/FSUtil.ts';
import ComplexAmount, * as camt from 'SGP0019PACKAGES/tddims@0.1/ComplexAmount.ts';
import { PrefixLogger } from '../src/sgp20-utils/deno/Logger.ts';
import {
	SGVST_PIXEL,

	Rectangle, RectangleSize, Vector2D,
	WidgetFilmstripInfo, PanelShape,

	SurfaceColor, surfaceColorToSvgFillAttrs,

	decodeDistance, decodeRectangle, decodeRectangleSize,

	svg, svgDefs,
	filmstripSize, filmstripSvg, knobSvg, panelShapeSvg,
	encodeStyleAttr,

	loadSvgDefsFrom,

	xmlBlob, mkdirAndWriteFile, mkdirAndWriteXmlFile,

	P0020_SHADOW_COLOR,
	P0020_BACK_COLOR,
	P0020_FRONT_COLOR,
	P0020_FRONT_SUBPANEL_COLOR,
} from '../src/sgp20-utils/deno/panels.ts';
import Unit, { UnitTable } from 'SGP0019PACKAGES/tddims@0.1/Unit.ts';
import { INCH, distanceUnits, inches } from 'SGP0019PACKAGES/tddims@0.1/units.ts';
import PrettyXMLEmitter, { XMLElement } from '../../P0019/src/sgutils/deno/prettyxmlemitter.ts';

interface Panel {
	shape: PanelShape,
	color: SurfaceColor,
}

const SGP20S_PANEL_SIZE : RectangleSize<ComplexAmount> = {
	width: {"inch": {numerator: 7, denominator: 2}},
	height: {"inch": {numerator: 7, denominator: 2}},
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

function xmlFileGenerationRule(xmlGenerator:() => XMLElement|Promise<XMLElement>) : BuildRule {
	return {
		targetType: "file",
		prereqs: ["make.ts"],
		async invoke(ctx:BuildContext) : Promise<void> {
			return mkdirAndWriteXmlFile(ctx.targetName, await xmlGenerator());
		}
	}
}

const STANDARD_SVG_DEFS = [
	...await loadSvgDefsFrom("../panel-designs/front-panel-with-svg-filters.svg")
];

const knobMinAngle = Math.PI * 2 * 3 / 8;
const knobMaxAngle = Math.PI * 2 * 9 / 8; 

const KNOB72_FILMSTRIP_INFO : WidgetFilmstripInfo = {
	frameCount: 64,
	minValue: knobMinAngle,
	maxValue: knobMaxAngle,
	frameSize: {
		width: {"inch": {numerator: 1, denominator: 1}},
		height: {"inch": {numerator: 1, denominator: 1}},
	}
}


const SGP20S_PANEL_SHAPE : PanelShape = {
	bounds: {
		minX: {},
		minY: {},
		maxX: SGP20S_PANEL_SIZE.width,
		maxY: SGP20S_PANEL_SIZE.height,
	},
	cornerRadius: {"inch": {numerator: 1, denominator: 8}},
	holeSets: [
		{
			bounds: {
				// For &6 screws, 5/32" is good!
				minX: {"inch": {numerator: -5, denominator: 64}},
				minY: {"inch": {numerator: -5, denominator: 64}},
				maxX: {"inch": {numerator: +5, denominator: 64}},
				maxY: {"inch": {numerator: +5, denominator: 64}},
			},
			cornerRadius: {"inch": {numerator: +5, denominator: 64}},
			positions: [
				0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12
			].flatMap(x => {
				x = x/2+0.25;
				return [{x, y:0.25}, {x, y:3.25}]
			}).map(pos => ({x: inches(pos.x), y: inches(pos.y)}))
		}
	]
}

const SGP20S_PANEL : Panel = {
	color: P0020_FRONT_COLOR,
	shape: SGP20S_PANEL_SHAPE,
};

const PANEL_EDGE_STROKE_WIDTH : ComplexAmount = inches(1, 100);

function beveledPanelSvg(panel:Panel, unit:Unit) : XMLElement {
	// TODO: Use a mask so that we can draw whatever graphics we want
	// on the front of the panel and have lighting apply correctly
	return panelShapeSvg(panel.shape, unit, {
		...surfaceColorToSvgFillAttrs(panel.color),
		"style": encodeStyleAttr({
			"stroke": "black",
			"stroke-width": decodeDistance(PANEL_EDGE_STROKE_WIDTH, unit),
			"filter": "url(#beveled-panel)"
		})
	})
}

function panelShadowSvg(panel:Panel, unit:Unit) : XMLElement {
	return panelShapeSvg(panel.shape, unit, {
		"style": encodeStyleAttr({
			"stroke": "black",
			"stroke-width": decodeDistance(PANEL_EDGE_STROKE_WIDTH, unit),
			"filter": "url(#panel-drop-shadow)"
		})
	})
}


function sgp20PanelFullSvg(unit:Unit) : XMLElement {
	return svg({
		size: SGP20S_PANEL_SIZE,

		// Bounds refers to the viewBox, which is in whatever units we want
		distanceUnit: unit,
		bounds: {
			minX: 0,
			minY: 0,
			maxX: decodeDistance(SGP20S_PANEL_SIZE.width, unit),
			maxY: decodeDistance(SGP20S_PANEL_SIZE.height, unit),
		},
	}, [
		svgDefs(STANDARD_SVG_DEFS),
		panelShadowSvg(SGP20S_PANEL, unit),
		beveledPanelSvg(SGP20S_PANEL, unit),
	])
}

class BuildRuleBuilder {
	rules: {[targetName:string]: BuildRule} = {};
	svgTargetNames: string[] = [];

	addSvgTarget(targetName:string, buildRule:BuildRule) {
		this.rules[targetName] = buildRule;
		this.svgTargetNames.push(targetName);
	}
	addSvgPngTarget(
		svgTargetName:string, svgBuildRule:BuildRule,
		pngTargetName:string, pngSize:RectangleSize<ComplexAmount>
	) {
		this.addSvgTarget(svgTargetName, svgBuildRule);
		this.rules[pngTargetName] = {
			prereqs: [svgTargetName],
			cmd: svgToPngCmd("tdb:prereq", "tdb:target", decodeRectangleSize(pngSize, SGVST_PIXEL))
		}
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

// SGVST_PIXEL would result in nicer numbers,
// but the filters assume inches, so we gotta use inches:
const SVG_DISTANCE_UNIT = INCH;

brb.addSvgPngTarget(
	"src/gen/svg/knob72.svg", xmlFileGenerationRule(() => filmstripSvg(KNOB72_FILMSTRIP_INFO, (angle, distanceUnit) => Promise.resolve(knobSvg(inches(0.75), angle, distanceUnit)), SVG_DISTANCE_UNIT)),
	"resource/knob72.png", filmstripSize(KNOB72_FILMSTRIP_INFO)
);
brb.addSvgPngTarget(
	"src/gen/svg/panel.svg", xmlFileGenerationRule(() => sgp20PanelFullSvg(SVG_DISTANCE_UNIT)),
	"resource/panel.png", SGP20S_PANEL_SIZE
);
brb.addRules({
	[cmakeGenerateResult]: {
		prereqs: ["CMakeLists.txt", "source"],
		cmd: ["cmake","-G",VST3_CMAKE_COMPILER,"-A",cmakeArch,"-D",`VST3_SDK_DIR=${VST3_SDK_DIR}`,"-D","SMTG_CREATE_PLUGIN_LINK=0","-S",".","-B",buildDir]
	},
	"generated-svgs": {
		prereqs: brb.svgTargetNames,
	},
	[vst3Target]: {
		targetType: "phony", // Let CMake figure it out!
		prereqs: [cmakeGenerateResult, "resource/knob72.png", "resource/panel.png"],
		cmd: ["cmake","--build",buildDir]
	},
});

const builder = new Builder({
	logger,
	rules: brb.rules,
	defaultTargetNames: [vst3Target]
});
builder.processCommandLine(Deno.args).then(Deno.exit);
