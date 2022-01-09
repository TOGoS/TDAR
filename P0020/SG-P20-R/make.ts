import Builder, {BuildContext, BuildFunction, BuildFunctionTransformer, BuildRule} from '../src/sgp20-utils/deno/Builder.ts';
import * as fsutil from '../src/sgp20-utils/deno/FSUtil.ts';
import Logger, {PrefixLogger, NULL_LOGGER} from '../src/sgp20-utils/deno/Logger.ts';
import ComplexAmount, * as camt from 'SGP0019PACKAGES/tddims@0.1/ComplexAmount.ts';
import Unit from 'SGP0019PACKAGES/tddims@0.1/Unit.ts';
import PrettyXMLEmitter from '../../P0019/src/sgutils/deno/prettyxmlemitter.ts';
import {XMLElement, XMLNode} from '../../P0019/src/sgutils/deno/rdfxml.ts';
import { runCmdAndRequireSuccess } from 'SGP0019PACKAGES/sgutils@0.1/cmdutil.ts';
import {
	REASON_HD_PIXEL, INCH, inches,

	Rectangle, RectangleSize, Vector2D,
	decodeRectangleSize, decodeComplexVector2D,

	PathBuilder,

	WidgetFilmstripInfo, filmstripSize,

	svg, svgDefs, knobSvg, svgTransformed, svgTranslated,
	encodeStyleAttr,
	filmstripSvg,

	loadSvgDefsFrom,
	
	mkdirAndWriteXmlFile,

	HoleSet,

	SurfaceColor, surfaceColorToSvgFillAttrs,

	P0020_SHADOW_COLOR,
	P0020_BACK_COLOR,
	P0020_FRONT_COLOR,
	P0020_FRONT_SUBPANEL_COLOR,
} from '../src/sgp20-utils/deno/panels.ts';

type FilePath = string;

//// Functions!

function vector2dAdd(a:Vector2D<number>, b:Vector2D<number>) : Vector2D<number> {
	return {
		x: a.x + b.x,
		y: a.y + b.y,
	};
}

type ResolveableList<T> = Promise<T[]>|(T|Promise<T>|Promise<T[]>)[];

async function resolveList<T>(x:ResolveableList<T>) : Promise<T[]> {
	if( Array.isArray(x) ) {
		const result : T[] = [];
		for( const p of x ) {
			const g = await p;
			if( Array.isArray(g) ) {
				for( const h of g ) {
					result.push(h);
				}
			} else {
				result.push(g);
			}
		}
		return result;
	}
	return x;
}

function cmdFunc(cmdish:ResolveableList<string>) : (ctx:BuildContext) => Promise<void> {
	const resolvedCmd = muffle(resolveList(cmdish));
	return (ctx:BuildContext) => {
		return resolvedCmd.then(cmd => {
			runCmdAndRequireSuccess({cmd}, {logger: ctx.logger});
		});
	};
}

/** Prevent unhandled rejections from p from crashing the process */
function muffle<V>(p:Promise<V>) : Promise<V> {
	p.catch((_e:Error) => {
		//console.warn(`Ignoring promise rejection: ${e.message}`);
	})
	return p;
}

//// Constants from the environment

function requireEnvAsync(name:string) : Promise<string> {
	const v = Deno.env.get(name);
	const p =
		v == undefined ?
		Promise.reject(new Error(`${name} not set`)) :
		Promise.resolve(v);
	p.catch( err => {
		console.warn(`Warning: ${err.message}; some targets might not be buildable`);
	})
	return p;
}

const RE2DRENDER_EXE_PROMISE = requireEnvAsync("RE2DRENDER_EXE");
const PYTHON_EXE_PROMISE = requireEnvAsync("PYTHON_EXE");
const BUILD45_PY = "../../P0015/scripts/build45.py";
const JUKEBOX_SDK_DIR_PROMISE = requireEnvAsync("JUKEBOX_SDK_DIR");

const UNIVERSAL45_PATH = "Output/Universal45/p0020r.u45";
const LOCAL45_PATH = "Intermediate-llvm/Testing"; // a somewhat arbitrary choice!

/*
1U = 1.75 inch = 345 hdrpx
7 / 4 inch = 345 hdrpx
4 * 7 / 4 inch = 4 * 345 hdrpx
7 inch = 4 * 345 hdrpx
7 * 25.4 mm = 4 * 345 hdrpx
7 * (254 / 10000) m = 4 * 345 hdrpx

7 * 254 / 10000 / 4 / 435 m = 1 hdrpx

1 hdrpx = 1778 / 17400000 m = 889 / 8700000 m
*/

//// Units

function reasonLdpx(numerator:number, denominator=1) {
	return {"reason-rack-ld-pixel": {numerator, denominator}};
}
function reasonHdpx(numerator:number, denominator=1) {
	return {"reason-rack-hd-pixel": {numerator, denominator}};
}

//// Dimensions

function caVector(x:number, y:number, unitName:string, denominator=1) : Vector2D<ComplexAmount> {
	return {
		x: {[unitName]: {numerator: x, denominator}},
		y: {[unitName]: {numerator: y, denominator}},
	};
}

const REASON_1U_SCREW_POSITIONS : Vector2D<ComplexAmount>[] = [
	caVector(-720, -50, "reason-rack-ld-pixel", 2),
	caVector(-720, +50, "reason-rack-ld-pixel", 2),
	caVector(+720, -50, "reason-rack-ld-pixel", 2),
	caVector(+720, +50, "reason-rack-ld-pixel", 2),
];
const REASON_1U_SCREW_POSITIONS_EXCEPT_TOP_LEFT : Vector2D<ComplexAmount>[] = [
	caVector(-720, +50, "reason-rack-ld-pixel", 2),
	caVector(+720, -50, "reason-rack-ld-pixel", 2),
	caVector(+720, +50, "reason-rack-ld-pixel", 2),
];
const STANDARD_1U_SCREW_POSITIONS : Vector2D<ComplexAmount>[] = [
	caVector(-147, -10, "inch", 16),
	caVector(-147,   0, "inch", 16),
	caVector(-147, +10, "inch", 16),
	caVector(+147, -10, "inch", 16),
	caVector(+147,   0, "inch", 16),
	caVector(+147, +10, "inch", 16),
];
const CORNER_1U_SCREW_POSITIONS : Vector2D<ComplexAmount>[] = [
	caVector(-147, -10, "inch", 16),
	caVector(-147, +10, "inch", 16),
	caVector(+147, -10, "inch", 16),
	caVector(+147, +10, "inch", 16),
];

const REASON_RACK_INTERRAIL_WIDTH = reasonLdpx(688);
const REASON_RACK_PANEL_WIDTH = reasonHdpx(3770);
const REASON_RACK_1U_HEIGHT = reasonHdpx(345);
const REASON_RACK_FOLDED_HEIGHT = reasonHdpx(150);
const REASON_RACK_FLIPPER_POSITION_FROM_TOP_LEFT:Vector2D<ComplexAmount> = {
	x: {"reason-rack-ld-pixel": {numerator: 41, denominator:2}},
	y: camt.scale(REASON_RACK_FOLDED_HEIGHT, {numerator: 1, denominator: 2}),
}

const REASON_RACK_DIMS : {[k:string]: RectangleSize<ComplexAmount>} = {
	PANEL_1U: {
		width: REASON_RACK_PANEL_WIDTH,
		height: REASON_RACK_1U_HEIGHT,
	},
	PANEL_FOLDED: {
		width: REASON_RACK_PANEL_WIDTH,
		height: REASON_RACK_FOLDED_HEIGHT,
	},
	BACK_1U: {
		width: REASON_RACK_INTERRAIL_WIDTH,
		height: REASON_RACK_1U_HEIGHT,
	},
	BACK_FOLDED: {
		width: REASON_RACK_INTERRAIL_WIDTH,
		height: REASON_RACK_FOLDED_HEIGHT,
	},
	PANEL_2U: {
		width: REASON_RACK_PANEL_WIDTH,
		height: camt.scale(REASON_RACK_1U_HEIGHT, 2),
	},
	BACK_2U: {
		width: REASON_RACK_INTERRAIL_WIDTH,
		height: camt.scale(REASON_RACK_1U_HEIGHT, 2),
	}
};

type TextEmitter = (text:string)=>unknown;
type PrettyXMLEmittable = (xmlEmitter:PrettyXMLEmitter) => Promise<void>;

function centeredBounds(size:RectangleSize<number>) : Rectangle<number> {
	return {
		minX: -size.width/2,
		minY: -size.height/2,
		maxX: +size.width/2,
		maxY: +size.height/2,
	};
}

const MOUNTING_HOLE_SVG_DEF : XMLElement = {
	name: "rect",
	attributes: {
		"id": "mounting-hole",
		"fill": "black",
		"x": "-0.25", "y": "-0.125",
		"width": "0.5",
		"height": "0.25",
		"rx": "0.125"
	},
	children: [],
};

const CABLE_HOLE_SVG_DEF : XMLElement = {
	name: "rect",
	attributes: {
		"id": "cable-hole",
		"fill": "black",
		"x": "-2", "y": "-0.125",
		"width": "4",
		"height": "0.25",
		"rx": "0.125"
	},
	children: [],
};

const GENERAL_EDGE_GRADIENT_SVG_DEF : XMLElement = {
	name: "linearGradient",
	attributes: {
		"id": "general-edge-gradient",
		"x1": 0.2, "y1": 0,
		"x2": 0.8, "y2": +1,
	}, children: [
		{
			name: "stop",
			attributes: {
				"offset": "0%",
				"stop-color": "#FFF",
			}
		},
		{
			name: "stop",
			attributes: {
				"offset": "100%",
				"stop-color": "#000",
			}
		},
	]
};

const GENERAL_BUMP_GRADIENT_SVG_DEF : XMLElement = {
	name: "radialGradient",
	attributes: {
		"id": "general-bump-gradient",
		"cx": 0.5, "cy": 0.5,
		"fx": 0.35,
		"fy": 0.15,
		"r" : 0.5,
	}, children: [
		{
			name: "stop",
			attributes: {
				"offset": "0%",
				"stop-color": "#FFF",
			}
		},
		{
			name: "stop",
			attributes: {
				"offset": "100%",
				"stop-color": "#000",
			}
		},
	]
};

const SCREW_GRADIENT_SVG_DEF : XMLElement = {
	name: "radialGradient",
	attributes: {
		"id": "screw-gradient",
		"cx": 0.5, "cy": 0.5,
		"fx": 0.35,
		"fy": 0.15,
		"r" : 0.5,
	}, children: [
		{
			name: "stop",
			attributes: {
				"offset": "0%",
				"stop-color": "silver",
			}
		},
		{
			name: "stop",
			attributes: {
				"offset": "100%",
				"stop-color": "gray",
			}
		},
	]
};

const STANDARD_SVG_DEFS = [
	MOUNTING_HOLE_SVG_DEF,
	GENERAL_EDGE_GRADIENT_SVG_DEF,
	GENERAL_BUMP_GRADIENT_SVG_DEF,
	SCREW_GRADIENT_SVG_DEF,
	CABLE_HOLE_SVG_DEF,
	...await loadSvgDefsFrom("../panel-designs/front-panel-with-svg-filters.svg")
];


function svgUse(id:string, extraAttrs:{[k:string]: string|number}|Vector2D<number>={}) : XMLElement {
	return {
		name: "use",
		attributes: {
			"xlink:href": id,
			...extraAttrs
		}
	};
}

function phillipsDriveSvg(rotation:number, diam:number) : XMLElement {
	return svgTransformed(
		`rotate(${rotation % 360})`,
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

// Approximately a #6?
function subPanelMountingScrewSvg(rotation:number) : XMLElement[] {
	return [
		{
			name: "circle",
			attributes: {
				"r": 1/8,
				"fill": "url(#general-bump-gradient)",
				"fill-opacity": 0.3,
			}
		},
		phillipsDriveSvg(rotation, 0.1)
	]
}

function mountingScrewShadowSvg() : XMLElement {
	const rad = 0.35/2
	return svgTranslated({x:-rad, y:-rad}, [
		{
			name: "circle",
			attributes: {
				"r": rad,
				"cx": rad,
				"cy": rad,
				"style": encodeStyleAttr({
					"fill": "black",
					"stroke": "black",
					"stroke-width": "0.01",
					"filter": "url(#panel-drop-shadow)"
				})
			}
		}
	]);
}

function mountingScrewSvg(rotation:number) : XMLElement[] {
	return [
		{
			name: "circle",
			attributes: {
				"r": 0.35/2,
				"cx": 0.01, "cy": 0.02,
				...surfaceColorToSvgFillAttrs(P0020_SHADOW_COLOR),
			}
		},
		{
			name: "circle",
			attributes: {
				"fill": "url(#screw-gradient)",
				"stroke": "black",
				"stroke-width": "0.01",
				"r": 0.35/2,
			}
		},
		phillipsDriveSvg(rotation, 0.2)
	];
}

function flipperPanelSvg(color:SurfaceColor) : XMLElement[] {
	const w = 7/8;
	const h = 5/8;
	const msx = w/2-1/8;
	const msy = h/2-1/8;
	return [
		{
			name: "rect",
			attributes: {
				"transform": `translate(${-w/2} ${-h/2})`,
				"width": w, "height": h,
				"rx": 1/8,
				"style": encodeStyleAttr({
					...surfaceColorToSvgFillAttrs(color),
					//"stroke": "url(#general-edge-gradient)",
					//"stroke-opacity": 0.3,
					//"stroke-width": 0.025,
					"filter": "url(#beveled-panel)"
				})
			}
		},
		svgTranslated({x: -msx, y:-msy}, subPanelMountingScrewSvg(100)),
		svgTranslated({x: +msx, y:-msy}, subPanelMountingScrewSvg(200)),
		svgTranslated({x: -msx, y:+msy}, subPanelMountingScrewSvg(300)),
		svgTranslated({x: +msx, y:+msy}, subPanelMountingScrewSvg(400)),
	]
}

function frontPanelSvg(imageSize:RectangleSize<ComplexAmount>) : XMLElement {
	const imageBounds = centeredBounds(decodeRectangleSize(imageSize, INCH));
	const panelBounds = imageBounds;

	const screwPositions = REASON_1U_SCREW_POSITIONS_EXCEPT_TOP_LEFT;
	let rotRand = 123;
	const mountingScrewSvgs:XMLElement[] = [];
	const mountingScrewRackShadowSvgs:XMLElement[] = [];
	for( const pos of screwPositions) {
		mountingScrewRackShadowSvgs.push(
			svgTranslated(
				decodeComplexVector2D(pos, INCH),
				[ mountingScrewShadowSvg() ],
			)
		);
		mountingScrewSvgs.push(
			svgTranslated(
				decodeComplexVector2D(pos, INCH),
				mountingScrewSvg(rotRand),
			)
		);
		rotRand = ((rotRand * 17 + 19) & 0xFF);
	}

	const mountingHolePositions = STANDARD_1U_SCREW_POSITIONS;
	const mountingHoleSet : HoleSet<number> = {
		cornerRadius: 0.125,
		bounds: {
			minX: -0.25, minY: -0.125,
			maxX: +0.25, maxY: +0.125,
		},
		positions: mountingHolePositions.map(pos => decodeComplexVector2D(pos, INCH))
	};
	return svg( {size: imageSize, bounds: imageBounds, distanceUnit: INCH}, [
		svgDefs(STANDARD_SVG_DEFS),

		...mountingScrewRackShadowSvgs,
		...frontPanelWithDropShadow(panelBounds, [mountingHoleSet]),
		{
			name: "text",
			attributes: {
				x: -8.5, y: panelBounds.minY + 0.55,
				style: "font-family: Arial Black; font-size:0.5; fill:white; opacity:0.75; stroke:none; alignment-baseline: middle",
			},
			children: ["SG-P20-R"],
		},
		svgTranslated(
			vector2dAdd(
				decodeComplexVector2D(REASON_RACK_FLIPPER_POSITION_FROM_TOP_LEFT, INCH),
				{ x: imageBounds.minX, y: imageBounds.minY }
			),
			flipperPanelSvg(P0020_FRONT_SUBPANEL_COLOR)
		),
		...mountingScrewSvgs
	]);
}

const FRONT_PANEL_ATTRS = {
	"style": encodeStyleAttr({
		...surfaceColorToSvgFillAttrs(P0020_FRONT_COLOR),
		"stroke": "black", "stroke-width": "0.01",
		"fill-rule": "evenodd",
		"filter": [
			"url(#beveled-panel)",
		].join(" "),
	})
}

const FRONT_PANEL_DROP_SHADOW_ATTRS = {
	"style": encodeStyleAttr({
		...surfaceColorToSvgFillAttrs(P0020_FRONT_COLOR),
		"stroke": "black",
		"stroke-width": "0.01",
		"fill-rule": "evenodd",
		"filter": [
			"url(#panel-drop-shadow)"
		].join(" "),
	})
}

function frontPanelRect(bounds:Rectangle<number>, holes:HoleSet<number>[]=[], attrs:{[name:string]: string|number}) : XMLElement {
	const pb = new PathBuilder();
	pb.offset = {x: -bounds.minX, y: -bounds.minY};
	pb.rectangle(bounds, 0.125);

	for( const hole of holes ) {
		for( const pos of hole.positions ) {
			pb.offset = {x: pos.x - bounds.minX, y: pos.y - bounds.minY};
			pb.rectangle(hole.bounds, hole.cornerRadius);
		}
	}

	return {
		name: "path",
		attributes: {
			"transform": `translate(${bounds.minX} ${bounds.minY})`,
			"d": pb.toD(),
			...attrs,
		}
	}
}

function frontPanelWithDropShadow(panelBounds:Rectangle<number>, holeSets:HoleSet<number>[]) : XMLElement[] {
	return [
		frontPanelRect(panelBounds, holeSets, FRONT_PANEL_DROP_SHADOW_ATTRS),
		frontPanelRect(panelBounds, holeSets, FRONT_PANEL_ATTRS),
	];
}

function backPanelRect(bounds:Rectangle<number>) : XMLElement {
	return {
		name: "rect",
		attributes: {
			"x": bounds.minX, "y": bounds.minY,
			"width": (bounds.maxX - bounds.minX), "height": (bounds.maxY - bounds.minY),
			"rx": "0.125",
			...surfaceColorToSvgFillAttrs(P0020_BACK_COLOR),
			"stroke": "black", "stroke-width": "0.01",
		}
	};
}

function frontFoldedPanelSvg() : XMLElement {
	const imageBounds = centeredBounds(decodeRectangleSize(REASON_RACK_DIMS.PANEL_FOLDED, INCH))

	return svg({
		size: REASON_RACK_DIMS.PANEL_FOLDED,
		bounds: imageBounds,
		distanceUnit: INCH,
	}, [
		svgDefs(STANDARD_SVG_DEFS),
		frontPanelRect(imageBounds, [], FRONT_PANEL_DROP_SHADOW_ATTRS),
		frontPanelRect(imageBounds, [], FRONT_PANEL_ATTRS),
		{
			name: "text",
			attributes: {
				x: -8.5, y: imageBounds.minY + 0.55,
				style: "font-family: Arial Black; font-size:0.5; fill:white; opacity:0.75; stroke:none",
			},
			children: ["SG-P20-R"],
		},
		svgTranslated(
			vector2dAdd(
				decodeComplexVector2D(REASON_RACK_FLIPPER_POSITION_FROM_TOP_LEFT, INCH),
				{ x: imageBounds.minX, y: imageBounds.minY }
			),
			flipperPanelSvg(P0020_FRONT_SUBPANEL_COLOR)
		),
	]);
}

function backFoldedPanelSvg() : XMLElement {
	const imageBounds = centeredBounds(decodeRectangleSize(REASON_RACK_DIMS.PANEL_FOLDED, INCH))
	const panelBounds = centeredBounds(decodeRectangleSize(REASON_RACK_DIMS.BACK_FOLDED, INCH))
	const fakeBounds = centeredBounds(decodeRectangleSize(REASON_RACK_DIMS.PANEL_1U, INCH))
	return svg({
		size: REASON_RACK_DIMS.PANEL_FOLDED,
		bounds: imageBounds,
		distanceUnit: INCH,
	}, [
		svgDefs(STANDARD_SVG_DEFS),
		rackBgImageSvg("back-edging", fakeBounds),
		rackBgImageSvg("back-rails+blackness", fakeBounds),
		// Any nuts would go here
		rackBgImageSvg("back-shadows", fakeBounds),
		backPanelRect(panelBounds),
		svgUse("#cable-hole"),
	]);
}

function imageSvg(path:string, bounds:Rectangle<number>) : XMLElement {
	return {
		name: "image",
		attributes: {
			"x": bounds.minX, "y": bounds.minY,
			"width": (bounds.maxX - bounds.minX), "height": (bounds.maxY - bounds.minY),
			"xlink:href": path,
		}
	}
}

function rackBgImageSvg(name:string, bounds:Rectangle<number>) {
	return imageSvg("../../../src/images/"+name+".png", bounds);
}

function cvDotAndLabelSvg(pos:Vector2D<number>, text:string) : XMLElement {
	return svgTranslated(pos, [
		{
			name: "circle",
			attributes: {
				"r": 0.1,
				"fill": "black"
			}
		},
		{
			name: "text",
			attributes: {
				"x": 0.5,
				"y": 0,
				"style": "font-family:Arial; font-size:0.25; font-weight:600; fill:white; opacity:0.75; stroke:none; alignment-baseline: middle"
			},
			children: [text]
		}
	]);
}


function backPanelSvg(imageSize:RectangleSize<ComplexAmount>, panelSize:RectangleSize<ComplexAmount>) : XMLElement {
	const imageBounds = centeredBounds(decodeRectangleSize(imageSize, INCH));
	const panelBounds = centeredBounds(decodeRectangleSize(panelSize, INCH));
	return svg({
		size: REASON_RACK_DIMS.PANEL_1U,
		bounds: imageBounds,
		distanceUnit: INCH,
	}, [
		rackBgImageSvg("back-edging", imageBounds),
		rackBgImageSvg("back-rails+blackness", imageBounds),
		rackBgImageSvg("back-shadows", imageBounds),
		backPanelRect(panelBounds),
		svgTranslated({x:imageBounds.minX, y:imageBounds.minY}, [
			cvDotAndLabelSvg({x: 7, y:  1/2}, "Note"),
			cvDotAndLabelSvg({x: 7, y:1+1/4}, "Gate"),
			cvDotAndLabelSvg({x:10, y:  1/2}, "L"),
			cvDotAndLabelSvg({x:10, y:1+1/4}, "R"),
		])
	]);
}

interface TextWriter {
	write(text:string):Promise<unknown>;
}

function deleteBeforeBuild(bf:BuildFunction) : BuildFunction {
	return async (ctx:BuildContext) => {
		await fsutil.makeRemoved(ctx.targetName);
		return bf(ctx);
	}
}

import { createDemoResolverFromEnv } from 'SGP0019PACKAGES/sgutils@0.1/activetool.ts';
import { BATIK_RASTERIZE_FUNCREF } from 'SGP0019PACKAGES/sgutils@0.1/tdarx/batik.ts';
import { ActiveResolver } from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';
import { Expression, NamedValueExpression, FunctionApplication, filePathToExpression } from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

let resolverPromise : Promise<ActiveResolver> | undefined;
function getResolver( opts:{logger?:Logger}={} ) : Promise<ActiveResolver> {
	return resolverPromise ??= createDemoResolverFromEnv(Deno.env, {
		logger: opts.logger
	});
}

type ArgValueExpressionish = Expression|string|number;
function exp(v:ArgValueExpressionish) : Expression {
	if( typeof(v) == 'number' ) {
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralNumber",
			literalValue: v
		}
	} else if( typeof(v) == 'string' ) {
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
			literalValue: v
		}
	} else {
		return v;
	}
}
function arg(name:string, value:number|string|Expression) : NamedValueExpression {
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
		name,
		valueExpression: exp(value)
	};
}
function fileArg(path:string) {
	return arg("files/"+path, filePathToExpression(path));
}
function funcall(functionRef:string, ...argLists:(NamedValueExpression[]|Record<string,ArgValueExpressionish>)[]) : FunctionApplication {
	const argumentExpressions:NamedValueExpression[] = [];
	for( const args of argLists ) {
		if( Array.isArray(args) ) {
			for( const arg of args ) {
				argumentExpressions.push(arg);
			}
		} else {
			for( const k in args ) {
				argumentExpressions.push(arg(
					k, args[k],
				));
			}
		}
	}
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
		functionRef,
		argumentExpressions
	}
}

function svgRasterizationBuildRule(name:string, targetSize:RectangleSize<number>) : BuildRule {
	const inputSvgFile = `src/gen/svg/${name}.svg`;
	return {
		prereqs: [inputSvgFile, "src/images", "../panel-designs/front-panel-with-svg-filters.svg"],
		async invoke(ctx:BuildContext) : Promise<void> {
			const resolver = await getResolver(ctx);
			const imageArgs : NamedValueExpression[] = [];
			// TODO: Scan the SVG for file references
			for await( const entry of Deno.readDir("src/images") ) {
				imageArgs.push(fileArg(`src/images/${entry.name}`));
			}
			imageArgs.push(fileArg(inputSvgFile))
			const expr = funcall(
				BATIK_RASTERIZE_FUNCREF, {
					"width": targetSize.width,
					"height": targetSize.height,
					"input-filename": inputSvgFile,
				}, imageArgs
			);
			return resolver.checkOutFile(expr, ctx.targetName);
		},
		buildFunctionTransformer: deleteBeforeBuild,
		targetType: "file",
	}
}

class Mutex {
	public logger : Logger = NULL_LOGGER;

	protected lockedBy : string|undefined = undefined;
	protected waiters : (()=>void)[] = [];

	// deno-lint-ignore no-explicit-any
	protected log(...stuff:any[]) {
		this.logger.log(...stuff);
	}

	protected lock(lockerName="anonymous locker") : Promise<void> {
		const prom = new Promise<void>( (resolve,_reject) => {
			this.waiters.push(() => {
				this.log(`lock: ${lockerName} has acquired my lock!`);
				this.lockedBy = lockerName;
				resolve();
			});
		});

		this.log(`lock: ${lockerName} wants to lock me; added to waiter list, poking.`);
		this.poke();
		return prom;
	}
	public async synchronized<X>(block:()=>Promise<X>, lockerName="anonymous locker") : Promise<X> {
		await this.lock(lockerName);
		try {
			this.log(`Running ${lockerName}'s synchronized block`);
			return await block();
		} finally {
			this.release();
		}
	}
	protected release() {
		this.log(`Releasing lock held by ${this.lockedBy}`);
		this.lockedBy = undefined;
		this.poke();
	}
	protected poke() {
		this.log(`poke: poking`);
		if( this.lockedBy !== undefined ) {
			this.log(`poke: already locked by ${this.lockedBy}; taking no action`);
			return;
		}
		this.log(`poke: not locked; any waiters?`);
		
		const waiter = this.waiters.shift();
		if( waiter ) {
			this.log(`poke: a waiter!  Calling them...`);
			waiter();
		} else {
			this.log(`poke: no waiters; taking no action`);
		}
	}
}

function makeBuildFunctionMutexer(mutex:Mutex) : BuildFunctionTransformer {
	return (cb:BuildFunction) => (ctx:BuildContext) => mutex.synchronized(() => cb(ctx), ctx.targetName);
}

const buildMutex = new Mutex();
buildMutex.logger = new PrefixLogger("SG-P20-R build mutex:", console);

const buildMutexer = makeBuildFunctionMutexer(buildMutex);

const finderLogger = new PrefixLogger("filesMatching:", NULL_LOGGER);

async function *filesMatching(dir:string, regex:RegExp, isDir=true) : AsyncGenerator<string> {
	if( regex.exec(dir) != null ) {
		finderLogger.log("including", dir)
		yield(dir);
	} else if( isDir ) {
		for await( const entry of Deno.readDir(dir) ) {
			const sub = dir+"/"+entry.name;
			finderLogger.log("recursing into", sub);
			for await( const x of filesMatching(sub, regex, entry.isDirectory) ) yield x;
		}
	}
}

const rackPluginPrereqs = filesMatching(".", /.*(?:\.cpp|\.h)$/);

async function *join(...iterables:(Iterable<string>|AsyncIterable<string>)[]) : AsyncIterable<string> {
	for(const iterable of iterables) {
		for await(const v of iterable) yield v;
	}
}

const knobMinAngle = Math.PI * 2 * 3 / 8;
const knobMaxAngle = Math.PI * 2 * 9 / 8;

const smallKnobGraphic : WidgetFilmstripInfo = {
	frameCount: 64,
	minValue: knobMinAngle,
	maxValue: knobMaxAngle,
	frameSize: {
		width: {"reasonldpx": {numerator: 20, denominator: 1}},
		height: {"reasonldpx": {numerator: 20, denominator: 1}},
	}
}
const knobGraphic : WidgetFilmstripInfo = {
	frameCount: 64,
	minValue: knobMinAngle,
	maxValue: knobMaxAngle,
	frameSize: {
		width: {"reasonldpx": {numerator: 50, denominator: 1}},
		height: {"reasonldpx": {numerator: 50, denominator: 1}},
	}
}

async function* promiseListToAsyncIterable<V>(promises:Promise<V>[]) : AsyncIterable<V> {
	for( const p of promises ) {
		yield p;
	}
}

function linkRule(sourcePathPromise:Promise<FilePath>) : BuildRule {
	return {
		prereqs: promiseListToAsyncIterable([sourcePathPromise]),
		invoke: async (ctx:BuildContext) => {
			await fsutil.makeRemoved(ctx.targetName);
			return Deno.link(await sourcePathPromise, ctx.targetName)
		}
	}
}

const gui2dFilesToCopyFromExample = [
	"GUI2D/PatchBrowseGroup.png",
	"GUI2D/TapeHorz.png",
	"GUI2D/SharedAudioJack.png",
	"GUI2D/SharedCVJack.png",
	"GUI2D/Placeholder.png",
];

function linkRules(toBecopied:string[], fromDirPromise:Promise<FilePath>) : {[name:string]: BuildRule} {
	const rules : {[name:string]: BuildRule} = {};
	for(const name of toBecopied) {
		//rules[name] = linkFrom(`${JUKEBOX_SDK_DIR}/Examples/SimpleInstrument/${name}`);
		rules[name] = linkRule(muffle(fromDirPromise.then(fromDir => `${fromDir}/${name}`)));
	}
	return rules;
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

function knobSvgGenerator(diameter:ComplexAmount) : (angle:number, distanceUnit:Unit) => Promise<XMLElement[]> {
	return (angle:number, distanceUnit:Unit) => Promise.resolve(knobSvg(diameter, angle, distanceUnit));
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

const brb = new BuildRuleBuilder();

brb.addSvgTarget("src/gen/svg/front.svg"       , xmlFileGenerationRule(() => frontPanelSvg(REASON_RACK_DIMS.PANEL_1U))),
brb.addSvgTarget("src/gen/svg/front-folded.svg", xmlFileGenerationRule(frontFoldedPanelSvg)),
brb.addSvgTarget("src/gen/svg/back.svg"        , xmlFileGenerationRule(() => backPanelSvg(REASON_RACK_DIMS.PANEL_1U, REASON_RACK_DIMS.BACK_1U))),
brb.addSvgTarget("src/gen/svg/back-folded.svg" , xmlFileGenerationRule(() => backFoldedPanelSvg())),
brb.addSvgTarget("src/gen/svg/knob.svg"        , xmlFileGenerationRule(() => filmstripSvg(knobGraphic, knobSvgGenerator(inches(1)), INCH))),
brb.addSvgTarget("src/gen/svg/small-knob.svg"  , xmlFileGenerationRule(() => filmstripSvg(smallKnobGraphic, knobSvgGenerator(inches(0.5)), INCH))),

brb.addRules({
	"GUI2D/front.png": svgRasterizationBuildRule("front", decodeRectangleSize(REASON_RACK_DIMS.PANEL_1U, REASON_HD_PIXEL)),
	"GUI2D/front-folded.png": svgRasterizationBuildRule("front-folded", decodeRectangleSize(REASON_RACK_DIMS.PANEL_FOLDED, REASON_HD_PIXEL)),
	"GUI2D/back.png": svgRasterizationBuildRule("back", decodeRectangleSize(REASON_RACK_DIMS.PANEL_1U, REASON_HD_PIXEL)),
	"GUI2D/back-folded.png": svgRasterizationBuildRule("back-folded", decodeRectangleSize(REASON_RACK_DIMS.PANEL_FOLDED, REASON_HD_PIXEL)),
	"GUI2D/knob.png": svgRasterizationBuildRule("knob", decodeRectangleSize(filmstripSize(knobGraphic), REASON_HD_PIXEL)),
	"GUI2D/small-knob.png": svgRasterizationBuildRule("small-knob", decodeRectangleSize(filmstripSize(smallKnobGraphic), REASON_HD_PIXEL)),
	...linkRules(gui2dFilesToCopyFromExample, JUKEBOX_SDK_DIR_PROMISE.then(jukeboxSdkDir => `${jukeboxSdkDir}/Examples/SimpleInstrument`)),
	"info.lua": {
		targetType: "file",
	},
	"motherboard_def.lua": {
		targetType: "file",
	},
	"realtime_controller.lua": {
		targetType: "file",
	},
	"GUI2D": {
		targetType: "directory",
		prereqs: [
			"generated-pngs",
			...gui2dFilesToCopyFromExample
		],
	},
	"GUI/Output": {
		targetType: "directory",
		prereqs: ["GUI2D"],
		async invoke(ctx:BuildContext) {
			await ctx.builder.build("run-re2drender", ctx);
		}
	},
	[LOCAL45_PATH]: {
		prereqs: join(["GUI/Output", "info.lua", "motherboard_def.lua", "realtime_controller.lua", "Resources"], rackPluginPrereqs),
		isDirectory: true,
		invoke: cmdFunc([PYTHON_EXE_PROMISE, BUILD45_PY, "local45", "Testing"]),
		buildFunctionTransformer: buildMutexer,
	},
	[UNIVERSAL45_PATH]: {
		prereqs: join(["GUI2D", "info.lua", "motherboard_def.lua", "realtime_controller.lua", "Resources"], rackPluginPrereqs),
		invoke: cmdFunc([PYTHON_EXE_PROMISE, BUILD45_PY, "universal45"]),
		buildFunctionTransformer: buildMutexer,
	},

	// Phony targets for convenience
	"run-re2drender": {
		// Note lack of prereqs!
		invoke: cmdFunc([RE2DRENDER_EXE_PROMISE, "GUI2D", "GUI"]),
		buildFunctionTransformer: buildMutexer,
	},
	"generated-pngs": {
		targetType: "phony",
		prereqs: [
			"GUI2D/front.png",
			"GUI2D/front-folded.png",
			"GUI2D/back.png",
			"GUI2D/back-folded.png",
			"GUI2D/knob.png",
			"GUI2D/small-knob.png",
		]
	},
	"generated-svgs": {
		targetType: "phony",
		prereqs: brb.svgTargetNames
	},
	"local45": {
		prereqs: [LOCAL45_PATH]
	},
	"universal45": {
		prereqs: [UNIVERSAL45_PATH]
	}
});

export default brb.rules;

if( import.meta.main ) {
	const builder = new Builder({
		logger: new PrefixLogger("SG-P20-R builder:", console),
		rules: brb.rules,
		globalPrerequisiteNames: ["make.ts"],
		defaultTargetNames: ["local45", "universal45"],
	});

	Deno.exit(await builder.processCommandLine(Deno.args));
}
