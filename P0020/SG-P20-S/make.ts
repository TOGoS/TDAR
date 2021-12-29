import Builder, { BuildContext, BuildError, BuildRule } from '../src/sgp20-utils/deno/Builder.ts';
import * as fsutil from '../src/sgp20-utils/deno/FSUtil.ts';
import ComplexAmount, * as camt from 'SGP0019PACKAGES/tddims@0.1/ComplexAmount.ts';
import { PrefixLogger } from '../src/sgp20-utils/deno/Logger.ts';
import {
	SGVST_PIXEL,

	Rectangle, RectangleSize, Vector2D,
	WidgetFilmstripInfo, PanelShape,

	SurfaceColor, surfaceColorToSvgFillAttrs,

	decodeDistance, decodeVector2d, decodeRectangleSize,

	svg, svgDefs, svgTransformed, svgTranslated,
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

// TODO: The RDF schema already defines panels and screws.
// Use those!
interface Panel {
	classRef: "xx:Widget/Panel",
	shape: PanelShape,
	color: SurfaceColor,
}

interface ScrewHead {
	classRef: "xx:Widget/ScrewHead",
	diameter: ComplexAmount,
	driveStyle: "xx:ScrewDrive/None"|"xx:ScrewDrive/Phillips"
	rotation: ComplexAmount
}

type Widget = Panel | ScrewHead;

interface PlacedWidget {
	position: Vector2D<ComplexAmount>,
	widget: Widget
}

//// Additional utility functions

function rat(numerator:number, denominator=1) {
	return {numerator, denominator}
}

//// Additional units

const DEGREE : Unit = {
	name: "degree",
	unitValue: {numerator: 1, denominator: 360},
	abbreviation: "deg",
	aliases: ["deg", "degree"],
};
const RADIAN : Unit = {
	name: "radian",
	unitValue: {numerator: 1, denominator: 2*Math.PI},
	abbreviation: "rad",
	aliases: ["rad", "radian"],
};
const ROTATION_UNITS : UnitTable = {
	"degree": DEGREE,
	"radian": RADIAN,
};

//// Load environment, set some consts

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

const FILTERS_SVG_FILE = "../panel-designs/front-panel-with-svg-filters.svg";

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
function svgFileGenerationRule(xmlGenerator:() => XMLElement|Promise<XMLElement>) : BuildRule {
	return {
		...xmlFileGenerationRule(xmlGenerator),
		prereqs: ["make.ts", FILTERS_SVG_FILE]
	}
}


const STANDARD_SVG_DEFS = [
	...await loadSvgDefsFrom(FILTERS_SVG_FILE)
];

//// Generic SVG generation

//// SVG Generation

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

function phillipsDriveSvg(rotation:ComplexAmount, slotLength:ComplexAmount, unit:Unit) : XMLElement {
	const degrees = camt.decode(rotation, DEGREE, ROTATION_UNITS);
	const diam = decodeDistance(slotLength, unit);
	return svgTransformed(
		`rotate(${degrees % 360})`,
		[
			{
				name: "line",
				attributes: {
					"stroke": "black",
					"stroke-opacity": 0.5,
					"stroke-width": diam/4,
					"x1": -diam/2, "x2": diam/2,
					"y1": 0, "y2": 0,
				}
			},
			{
				name: "line",
				attributes: {
					"stroke": "black",
					"stroke-opacity": 0.5,
					"stroke-width": diam/4,
					"x1": 0, "x2": 0,
					"y1": -diam/2, "y2": diam/2,
				}
			}
		]
	)
}

function screwHeadSvg(screw:ScrewHead, unit:Unit) : XMLElement[] {
	return [
		{
			name: "circle",
			attributes: {
				"fill": "url(#screw-gradient)",
				"stroke": "black",
				"stroke-width": decodeDistance(inches(1, 100), unit),
				"r": decodeDistance(screw.diameter, unit)/2,
			}
		},
		phillipsDriveSvg(screw.rotation, camt.scale(screw.diameter, rat(1, 2)), unit)
	];
}

function widgetSvg(widget:Widget, unit:Unit) : XMLElement[] {
	switch( widget.classRef ) {
	case 'xx:Widget/Panel':
		return [beveledPanelSvg(widget, unit)];
	case 'xx:Widget/ScrewHead':
		return screwHeadSvg(widget, unit);
	}
}

function widgetPanelShape(widget:Widget) : PanelShape {
	switch( widget.classRef ) {
	case 'xx:Widget/Panel':
		return widget.shape;
	case 'xx:Widget/ScrewHead':
		return {
			bounds: {
				minX: camt.scale(widget.diameter, rat(-1,2)),
				minY: camt.scale(widget.diameter, rat(-1,2)),
				maxX: camt.scale(widget.diameter, rat(+1,2)),
				maxY: camt.scale(widget.diameter, rat(+1,2)),
			},
			cornerRadius: camt.scale(widget.diameter, rat(+1,2)),
			holeSets: []
		}
	}
}

type ShadowFilterRef = "#panel-drop-shadow"|"#screw-drop-shadow";

function shadowSvg(shape:PanelShape, unit:Unit, filterRef:ShadowFilterRef) : XMLElement {
	return panelShapeSvg(shape, unit, {
		"style": encodeStyleAttr({
			"stroke": "black",
			"stroke-width": decodeDistance(PANEL_EDGE_STROKE_WIDTH, unit),
			"filter": `url(${filterRef})`
		})
	})
}

// This code is so bclunky!
// TTSGCG is already so much better.
// e.g. I have an SVGGenerator that knows the native unit
// so unit doesn't have to be explicitly passed into each function!
//
// I guess I am doing things intentionally clunky to drive home the point
// that P0020 is a prototype.

/** shadows and then widgets */
function *shadowLayer(widgets:PlacedWidget[], unit:Unit, filterRef:ShadowFilterRef) : Generator<XMLElement> {
	for( const w of widgets ) {
		yield svgTranslated(decodeVector2d(w.position, unit), [shadowSvg(widgetPanelShape(w.widget), unit, filterRef)]);
	}
}
function *widgetLayer(widgets:PlacedWidget[], unit:Unit) : Generator<XMLElement> {
	for( const w of widgets ) {
		yield svgTranslated(decodeVector2d(w.position, unit), widgetSvg(w.widget, unit));
	}
}

function *togPanelScrewHolePositions(panelSize:RectangleSize<ComplexAmount>) : Generator<Vector2D<ComplexAmount>> {
	const widthIn = decodeDistance(panelSize.width, INCH);
	const heightIn = decodeDistance(panelSize.height, INCH);
	for( let y of [0.25, heightIn-0.25]) {
		for( let x=0.25; x<widthIn; x += 0.5) {
			yield({x: inches(x), y: inches(y)});
		}
	}
}


//// Specific widget info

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

const SGP20S_PANEL_SIZE : RectangleSize<ComplexAmount> = {
	width: {"inch": {numerator: 7, denominator: 2}},
	height: {"inch": {numerator: 7, denominator: 2}},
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
			positions: [...togPanelScrewHolePositions(SGP20S_PANEL_SIZE)]
		}
	]
}

const SGP20S_PANEL : Panel = {
	classRef: 'xx:Widget/Panel',
	color: P0020_FRONT_COLOR,
	shape: SGP20S_PANEL_SHAPE,
};

const PANEL_EDGE_STROKE_WIDTH : ComplexAmount = inches(1, 100);

interface Translarotation {
	position: Vector2D<ComplexAmount>,
	rotation: ComplexAmount,
}

function sgp20PanelFullSvg(unit:Unit) : XMLElement {

	const placedPanel : PlacedWidget = {
		position: {x: {}, y: {}},
		widget: SGP20S_PANEL
	};
	const number6ScrewHead : Omit<ScrewHead, "rotation"> = {
		classRef: "xx:Widget/ScrewHead",
		diameter: inches(1, 4),
		driveStyle: "xx:ScrewDrive/Phillips",
	}
	const placedScrews : PlacedWidget[] = [
		{
			position: {x: inches(3,4), y:inches(1,4)},
			widget: {
				...number6ScrewHead,
				rotation: {"degree": rat(10)},
			}
		},
		{
			position: {x: inches(3.5*4 - 1,4), y:inches(1,4)},
			widget: {
				...number6ScrewHead,
				rotation: {"degree": rat(66)},
			}
		},
		{
			position: {x: inches(1,4), y:inches(13,4)},
			widget: {
				...number6ScrewHead,
				rotation: {"degree": rat(33)},
			}
		},
		{
			position: {x: inches(3.5*4 - 1,4), y:inches(13,4)},
			widget: {
				...number6ScrewHead,
				rotation: {"degree": rat(80)},
			}
		}
	];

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
		...shadowLayer([placedPanel, ...placedScrews], unit, "#panel-drop-shadow"),
		...widgetLayer([placedPanel],	unit),
		...shadowLayer([...placedScrews], unit, "#screw-drop-shadow"),
		...widgetLayer([...placedScrews], unit),
	]);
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

interface BuildVariant {
	cmakeArch : string,
}

const ALL_BUILD_VARIANTS : {[k:string]: BuildVariant} = {
	// Names are chosen to match those found in *.vst/Contents
	"x86_64-win": {
		cmakeArch: "x64",
	},
	"x86-win": {
		cmakeArch: "Win32",
	},
};

type FilePath = string;

const buildRoot = "build";
const pluginName = "SGP20S";
const archiVstTargetDirs : FilePath[] = [];
const universalVstTargetDir : FilePath = `build/universal/VST3/Debug/${pluginName}.vst3`;

const buildPrereqs = ["resource/knob72.png", "resource/panel.png", "src/plugin/cpp"];

for( const variantSlug in ALL_BUILD_VARIANTS ) {
	const variant = ALL_BUILD_VARIANTS[variantSlug];
	const buildDir = `${buildRoot}/${variantSlug}`;
	const cmakeGenerateResult = `${buildDir}/CMakeCache.txt`
	const vst3TargetDir = `${buildDir}/VST3/Debug/${pluginName}.vst3`;
	archiVstTargetDirs.push(vst3TargetDir);

	brb.addRules({
		[cmakeGenerateResult]: {
			prereqs: ["CMakeLists.txt", "src/plugin/cpp"],
			cmd: ["cmake","-G",VST3_CMAKE_COMPILER,"-A",variant.cmakeArch,"-D",`VST3_SDK_DIR=${VST3_SDK_DIR}`,"-D","SMTG_CREATE_PLUGIN_LINK=0","-S",".","-B",buildDir]
		},
		[vst3TargetDir]: {
			targetType: "phony", // Let CMake figure it out!
			prereqs: [cmakeGenerateResult, ...buildPrereqs],
			cmd: ["cmake","--build",buildDir]
		},
	});
}

function fileExists(path:FilePath) : Promise<boolean> {
	return Deno.stat(path).then(
		(_ : Deno.FileInfo) => true,
		(e : Error) => {
			if( e.name == "NotFound" ) return false;
			return Promise.reject(e);
		}
	);
}

type CopyFunction = (inPath:FilePath, outPath:FilePath) => Promise<void>;

async function mergeDirs(inPath:FilePath, outPath:FilePath, copier:CopyFunction) : Promise<void> {
	//console.log(`cpRIgnoringExisting('${inPath}', '${outPath}')...`);

	const inStat = await Deno.stat(inPath);
	if( inStat.isDirectory ) {
		for await( const entry of Deno.readDir(inPath) ) {
			await mergeDirs(inPath+"/"+entry.name, outPath+"/"+entry.name, copier);
		}
	} else {
		if( await fileExists(outPath) ) {
			//console.log(`cpRIgnoringExisting('${inPath}', '${outPath}'): is file, target exists; skipping`);
			return;
		} else {
			await fsutil.mkParentDirs(outPath);
			await copier(inPath, outPath);
		}
	}
}

brb.addRules({
	[universalVstTargetDir]: {
		prereqs: archiVstTargetDirs,
		targetType: "phony", // "directory"
		async invoke(ctx:BuildContext) : Promise<void> {
			console.log(`Arch target dirs: ${archiVstTargetDirs.join(';')}`);
			await fsutil.makeRemoved(ctx.targetName, {recursive:true});
			for( const archVst3Dir of archiVstTargetDirs ) {
				await mergeDirs(archVst3Dir, ctx.targetName, Deno.link);
			}
		}
	}
})

// SGVST_PIXEL would result in nicer numbers,
// but the filters assume inches, so we gotta use inches:
const SVG_DISTANCE_UNIT = INCH;

brb.addSvgPngTarget(
	"src/gen/svg/knob72.svg", svgFileGenerationRule(() => filmstripSvg(KNOB72_FILMSTRIP_INFO, (angle, distanceUnit) => Promise.resolve(knobSvg(inches(0.75), angle, distanceUnit)), SVG_DISTANCE_UNIT)),
	"resource/knob72.png", filmstripSize(KNOB72_FILMSTRIP_INFO)
);
brb.addSvgPngTarget(
	"src/gen/svg/panel.svg", svgFileGenerationRule(() => sgp20PanelFullSvg(SVG_DISTANCE_UNIT)),
	"resource/panel.png", SGP20S_PANEL_SIZE
);
brb.addRules({
	"generated-svgs": {
		prereqs: brb.svgTargetNames,
	},
});

const builder = new Builder({
	logger,
	rules: brb.rules,
	defaultTargetNames: [universalVstTargetDir]
});
builder.processCommandLine(Deno.args).then(Deno.exit);
