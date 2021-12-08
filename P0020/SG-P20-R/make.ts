//import Builder, {BuildContext, BuildFunction, BuildFunctionTransformer, BuildRule} from '../../../TDBuilder/Builder.ts';
//import * as fsutil from '../../../TDBuilder/FSUtil.ts';
import Builder, {BuildContext, BuildFunction, BuildFunctionTransformer, BuildRule} from 'https://deno.land/x/tdbuilder@0.5.6/Builder.ts';
import * as fsutil from 'https://deno.land/x/tdbuilder@0.5.6/FSUtil.ts';
import Logger, {NULL_LOGGER} from 'https://deno.land/x/tdbuilder@0.5.6/Logger.ts';
import Unit, {UnitTable} from '../../P0019/src/sgutils/deno/tddims/Unit.ts';
import {INCH, distanceUnits, inches} from '../../P0019/src/sgutils/deno/tddims/units.ts';
import ComplexAmount, * as camt from '../../P0019/src/sgutils/deno/tddims/ComplexAmount.ts';
import PrettyXMLEmitter from '../../P0019/src/sgutils/deno/prettyxmlemitter.ts';
import {XMLElement, XMLNode} from '../../P0019/src/sgutils/deno/rdfxml.ts';

//// Types!

interface Vector2D<N> {
	x: N, y: N
}

interface RectangleSize<N> {
	width: N;
	height: N;
}

interface Rectangle<N> {
	minX: N; minY: N;
	maxX: N; maxY: N;
}

//// Functions!

function vector2dAdd(a:Vector2D<number>, b:Vector2D<number>) : Vector2D<number> {
	return {
		x: a.x + b.x,
		y: a.y + b.y,
	};
}

//// Constants from the environment

function requireEnv(name:string) : string {
	const v = Deno.env.get(name);
	if( v ) return v;
	throw new Error(`${name} (environment variable) not set`);
}

const BATIK_RASTERIZER_EXE = Deno.env.get("BATIK_EXE");
const BATIK_RASTERIZER_JAR = Deno.env.get("BATIK_RASTERIZER_JAR") ?? "(please set BATIK_RASTERIZER_JAR)";
const JAVA_EXE = Deno.env.get("JAVA_EXE") ?? "java";
const BATIK_RASTERIZER_CMD : string[] = BATIK_RASTERIZER_EXE ? [BATIK_RASTERIZER_EXE] : [JAVA_EXE, "-jar", BATIK_RASTERIZER_JAR];
const RE2DRENDER_EXE = Deno.env.get("RE2DRENDER_EXE") ?? "(please set RE2DRENDER_EXE)";
const PYTHON_EXE = Deno.env.get("PYTHON_EXE") ?? "python";
const BUILD45_PY = "../../P0015/scripts/build45.py";
const JUKEBOX_SDK_DIR = requireEnv("JUKEBOX_SDK_DIR");

const UNIVERSAL45_PATH = "Output/Universal45/p0020r.u45";
const LOCAL45_PATH = "Intermediate-llvm/Testing"; // a somewhat arbitrary choice!

class PrefixLogger implements Logger {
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

const REASON_HD_PIXEL : Unit = {
	unitValue: {numerator: 889, denominator: 6900000},
	name: "reason-rack-hd-pixel",
	abbreviation: "reasonhdpx",
	aliases: ["reasonhdpx"]
};

const REASON_LD_PIXEL : Unit = {
	unitValue: {numerator: 889, denominator: 1380000},
	name: "reason-rack-ld-pixel",
	abbreviation: "reasonldpx",
	aliases: ["reasonldpx"]
};


const REASON_UNIT_TABLE : UnitTable = {
	"reason-rack-hd-pixel": REASON_HD_PIXEL,
	"reason-rack-ld-pixel": REASON_LD_PIXEL,
	...distanceUnits
};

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

/**
 * Red, green, blue, and alpha values, stored as intensity.
 * You must apply a transfer function (approximated by linearToSrgb)
 * to get 0-255 RGB values.
*/
interface SurfaceColor {
	r:number, g:number, b:number, a:number
}
function linearToSrgb(i:number):number {
	const c = Math.pow(i, 0.45);
	if( c > 1 ) return 255;
	return (c*255)|0;
}
function scaleSurfaceColorBrightness(c:SurfaceColor, s:number) : SurfaceColor {
	return {
		r: c.r * s,
		g: c.g * s,
		b: c.b * s,
		a: c.a
	};
}

const CC_0 = '0'.charCodeAt(0);
const CC_A_MINUS_10 = 'A'.charCodeAt(0) - 10;
function hexDigit(n:number) : string {
	n = n & 0xF;
	return String.fromCharCode(n + (n < 10 ? CC_0 : CC_A_MINUS_10));
}
/** Turn a linear intensity value into a pair of hex digits representing the sRGB-encoded value */
function mex(c:number) {
	c = linearToSrgb(c);
	return hexDigit(c/16) + hexDigit(c);
}

/**
 * rgba(...) values not universally supported (e.g. Batik doesn't like them).
 * Combine fill with fill-opacity, instead.
 */
function surfaceColorToSvgFillAttrs(c:SurfaceColor) : {"fill": string, "fill-opacity": string} {
	return {
		"fill": `#${mex(c.r)}${mex(c.g)}${mex(c.b)}`,
		"fill-opacity": ""+c.a
	};
}

const P0020_FRONT_COLOR : SurfaceColor = {r:0.20, g:0.25, b:0.20, a:1.0};
const P0020_FRONT_SUBPANEL_COLOR : SurfaceColor = scaleSurfaceColorBrightness(P0020_FRONT_COLOR, 1.25);
const P0020_BACK_COLOR : SurfaceColor = scaleSurfaceColorBrightness(P0020_FRONT_COLOR, 0.625);
/** Color of widget shadows on panels */
const P0020_SHADOW_COLOR : SurfaceColor = {r:0, g:0, b:0, a:1/6};

function decodeComplexSize(size:RectangleSize<ComplexAmount>, unit:Unit, unitTable:UnitTable) : RectangleSize<number> {
	return {
		width: camt.decode(size.width, unit, unitTable),
		height: camt.decode(size.height, unit, unitTable),
	};
}

function decodeComplexVector2D(vect:Vector2D<ComplexAmount>, unit:Unit, unitTable:UnitTable) : Vector2D<number> {
	return {
		x: camt.decode(vect.x, unit, unitTable),
		y: camt.decode(vect.y, unit, unitTable),
	}
}

function getInches(amount:ComplexAmount) : number {
	return camt.decode(amount, INCH, REASON_UNIT_TABLE);
}

type TextEmitter = (text:string)=>unknown;
type PrettyXMLEmittable = (xmlEmitter:PrettyXMLEmitter) => Promise<void>;

//// SVG emission stuff

interface SVGOptions {
	size: RectangleSize<ComplexAmount>,
	bounds: Rectangle<number>,
}

function emitXml(xml:XMLElement, emitter:TextEmitter) : Promise<void> {
	const xmlEmitter = new PrettyXMLEmitter(emitter, {pretty: true});
	xmlEmitter.emit(xml);
	return Promise.resolve();
}

async function emitSvg(content:PrettyXMLEmittable, opts:SVGOptions, emitter:TextEmitter) : Promise<void> {
	const xmlEmitter = new PrettyXMLEmitter(emitter, {pretty: true});
	
	emitter('<?xml version="1.0" standalone="no"?>\n');
	const svgTag = svg(opts);
	xmlEmitter.openElement(svgTag.name, svgTag.attributes);
	await content(xmlEmitter);
	xmlEmitter.closeElement("svg");
	xmlEmitter.endFile();
}

//// SVG Element Generation

function svg(opts:SVGOptions, children:XMLElement[]=[]) : XMLElement {
	const bounds = opts.bounds;
	const widthIn = getInches(opts.size.width);
	const heightIn = getInches(opts.size.height);

	return {
		name: "svg",
		attributes:	{
			"xmlns": "http://www.w3.org/2000/svg",
			"xmlns:xlink": "http://www.w3.org/1999/xlink",
			"width": `${widthIn}in`,
			"height": `${heightIn}in`,
			"viewBox": `${bounds.minX} ${bounds.minY} ${bounds.maxX - bounds.minX} ${bounds.maxY - bounds.minY}`
		},
		children
	}
}

function svgDefs(children:XMLElement[]) : XMLElement {
	return {
		name: "defs",
		children
	};
}

function svgIdentified(id:string, elements:XMLElement[]) : XMLElement {
	return {
		name: "g",
		attributes: {
			"id": id,
		},
		children: elements
	}
}

function svgTransformed(transform:string, transformed:XMLElement[]) : XMLElement {
	return {
		name: "g",
		attributes: {
			transform
		},
		children: transformed
	}
}
function svgTranslated(t:Vector2D<number>, transformed:XMLElement[]) : XMLElement {
	return svgTransformed(`translate(${t.x}, ${t.y})`, transformed);
}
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

import * as rdfxml from '../../P0019/src/sgutils/deno/rdfxml.ts';

function loadDefs(element:XMLElement, into:XMLNode[]) {
	if( !element.children ) return;

	if( element.name == 'defs' ) {
		for( const subElement of element.children ) {
			if( typeof(subElement) == 'object' ) {
				into.push(subElement);
			}
		}
	} else {
		for( const subElement of element.children ) {
			if( typeof(subElement) == 'object' ) {
				loadDefs(subElement, into);
			}
		}		
	}
}

async function loadSvgDefsFrom(file:string) : Promise<XMLElement[]> {
	const text = await Deno.readTextFile(file);
	const root = rdfxml.parseXmlNode(text, {filename:file, lineNumber:1, columnNumber:1}, {trimWhitespace: true});
	const defs : XMLElement[] = [];
	if( typeof(root) == 'object' ) {
		loadDefs(root, defs);
	}
	return defs;
}

function frontPanelSvg(imageSize:RectangleSize<ComplexAmount>) : XMLElement {
	const imageBounds = centeredBounds(decodeComplexSize(imageSize, INCH, REASON_UNIT_TABLE));
	const panelBounds = imageBounds;

	const screwPositions = REASON_1U_SCREW_POSITIONS_EXCEPT_TOP_LEFT;
	let rotRand = 123;
	const mountingScrewSvgs:XMLElement[] = [];
	const mountingScrewRackShadowSvgs:XMLElement[] = [];
	for( const pos of screwPositions) {
		mountingScrewRackShadowSvgs.push(
			svgTranslated(
				decodeComplexVector2D(pos, INCH, REASON_UNIT_TABLE),
				[ mountingScrewShadowSvg() ],
			)
		);
		mountingScrewSvgs.push(
			svgTranslated(
				decodeComplexVector2D(pos, INCH, REASON_UNIT_TABLE),
				mountingScrewSvg(rotRand),
			)
		);
		rotRand = ((rotRand * 17 + 19) & 0xFF);
	}

	const mountingHolePositions = STANDARD_1U_SCREW_POSITIONS;
	const mountingHoleSet : HoleSet = {
		rx: 0.125,
		bounds: {
			minX: -0.25, minY: -0.125,
			maxX: +0.25, maxY: +0.125,
		},
		positions: mountingHolePositions.map(pos => decodeComplexVector2D(pos, INCH, REASON_UNIT_TABLE))
	};
	return svg( {size: imageSize, bounds: imageBounds}, [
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
				decodeComplexVector2D(REASON_RACK_FLIPPER_POSITION_FROM_TOP_LEFT, INCH, REASON_UNIT_TABLE),
				{ x: imageBounds.minX, y: imageBounds.minY }
			),
			flipperPanelSvg(P0020_FRONT_SUBPANEL_COLOR)
		),
		...mountingScrewSvgs
	]);
}

// TTSGCG's path representations are better lol
class PathBuilder {
	protected tokens : (string|number)[] = [];
	public offset : Vector2D<number> = {x:0, y:0};

	protected addPoint(type:string, ...params:(number)[]) {
		this.tokens.push(type)
		for( let i=0; i<params.length; ++i ) {
			this.tokens.push( params[i] + ((i%2 == 0) ? this.offset.x : this.offset.y));
		}
	}

	M(x:number, y:number) {
		this.addPoint("M", x, y);
	}
	L(x:number, y:number) {
		this.addPoint("L", x, y);
	}
	Q(x1:number, y1:number, x:number, y:number) {
		this.addPoint("Q", x1, y1, x, y);
	}

	rectangle(bounds: Rectangle<number>, rx:number) {
		this.M(bounds.minX + rx, bounds.minY);
		this.L(bounds.maxX - rx, bounds.minY);
		this.Q(bounds.maxX, bounds.minY, bounds.maxX, bounds.minY + rx);
		this.L(bounds.maxX, bounds.maxY - rx);
		this.Q(bounds.maxX, bounds.maxY, bounds.maxX - rx, bounds.maxY);
		this.L(bounds.minX + rx, bounds.maxY);
		this.Q(bounds.minX, bounds.maxY, bounds.minX, bounds.maxY - rx);
		this.L(bounds.minX, bounds.minY + rx);
		this.Q(bounds.minX, bounds.minY, bounds.minX + rx, bounds.minY);
	}

	public clear() {
		this.tokens.length = 0;
	}

	public toD() {
		return this.tokens.map(t => (typeof(t) === 'number') ? t.toFixed(4) : t).join(" ");
	}
}

function encodeStyleAttr(cssAttrs:{[k:string]: string|number}):string {
	const p = [];
	for( const k in cssAttrs ) {
		p.push(`${k}:${cssAttrs[k]}`);
	}
	return p.join('; ');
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


interface HoleSet {
	rx: number,
	bounds: Rectangle<number>,
	positions: Vector2D<number>[],
}

function frontPanelRect(bounds:Rectangle<number>, holes:HoleSet[]=[], attrs:{[name:string]: string|number}) : XMLElement {
	const pb = new PathBuilder();
	pb.offset = {x: -bounds.minX, y: -bounds.minY};
	pb.rectangle(bounds, 0.125);

	for( const hole of holes ) {
		for( const pos of hole.positions ) {
			pb.offset = {x: pos.x - bounds.minX, y: pos.y - bounds.minY};
			pb.rectangle(hole.bounds, hole.rx);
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

function frontPanelWithDropShadow(panelBounds:Rectangle<number>, holes:HoleSet[]) : XMLElement[] {
	return [
		frontPanelRect(panelBounds, holes, FRONT_PANEL_DROP_SHADOW_ATTRS),
		frontPanelRect(panelBounds, holes, FRONT_PANEL_ATTRS),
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
	const imageBounds = centeredBounds(decodeComplexSize(REASON_RACK_DIMS.PANEL_FOLDED, INCH, REASON_UNIT_TABLE))
	return svg({
		size: REASON_RACK_DIMS.PANEL_FOLDED,
		bounds: imageBounds
	}, [
		svgDefs(STANDARD_SVG_DEFS),
		frontPanelRect(imageBounds, [], FRONT_PANEL_DROP_SHADOW_ATTRS),
		//frontPanelRect(imageBounds, [], FRONT_PANEL_ATTRS),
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
				decodeComplexVector2D(REASON_RACK_FLIPPER_POSITION_FROM_TOP_LEFT, INCH, REASON_UNIT_TABLE),
				{ x: imageBounds.minX, y: imageBounds.minY }
			),
			flipperPanelSvg(P0020_FRONT_SUBPANEL_COLOR)
		),
	]);
}

function backFoldedPanelSvg() : XMLElement {
	const imageBounds = centeredBounds(decodeComplexSize(REASON_RACK_DIMS.PANEL_FOLDED, INCH, REASON_UNIT_TABLE))
	const panelBounds = centeredBounds(decodeComplexSize(REASON_RACK_DIMS.BACK_FOLDED, INCH, REASON_UNIT_TABLE))
	const fakeBounds = centeredBounds(decodeComplexSize(REASON_RACK_DIMS.PANEL_1U, INCH, REASON_UNIT_TABLE))
	return svg({
		size: REASON_RACK_DIMS.PANEL_FOLDED,
		bounds: imageBounds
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
	const imageBounds = centeredBounds(decodeComplexSize(imageSize, INCH, REASON_UNIT_TABLE));
	const panelBounds = centeredBounds(decodeComplexSize(panelSize, INCH, REASON_UNIT_TABLE));
	return svg({
		size: REASON_RACK_DIMS.PANEL_1U,
		bounds: imageBounds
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

type Degrees = number;

function knobSvg(knobDiameter:ComplexAmount, angle:Degrees) : XMLElement[] {
	const knobDiamIn = camt.decode(knobDiameter, INCH, REASON_UNIT_TABLE);
	const knobRadIn = knobDiamIn / 2;

	return [
		{
			name: "circle",
			attributes: {
				"cx": knobRadIn/8,
				"cy": knobRadIn/5,
				"r": knobRadIn,
				...surfaceColorToSvgFillAttrs(P0020_SHADOW_COLOR),
			}
		},
		{
			name: "circle",
			attributes: {
				"stroke": "black",
				"fill": "silver",
				"stroke-width": "0.01",
				"r": knobRadIn,
			}
		},
		{
			name: "line",
			attributes: {
				"stroke": "black",
				"stroke-width": "0.1",
				"x1": 0, "y1": 0,
				"x2": knobRadIn*Math.cos(angle),
				"y2": knobRadIn*Math.sin(angle),
			}
		}
	]
}

function emitKnobSvg(controlArea:RectangleSize<ComplexAmount>, knobDiameter:ComplexAmount, frameCount:number, emitter:TextEmitter) : Promise<void> {
	const imageSize:RectangleSize<ComplexAmount> = {
		width: controlArea.width,
		height: camt.scale(controlArea.height, frameCount)
	};
	const frameWidth = camt.decode(controlArea.width, INCH, REASON_UNIT_TABLE);
	const frameHeight = camt.decode(controlArea.height, INCH, REASON_UNIT_TABLE);
	const stripHeight = camt.decode(imageSize.height, INCH, REASON_UNIT_TABLE)
	const imageBounds : Rectangle<number> = {
		minX: 0, minY: 0,
		maxX: frameWidth, maxY: stripHeight,
	}
	const knobCX = frameWidth/2;
	const knobCY = frameHeight/2;

	const minAngle = Math.PI * 2 * 3 / 8;
	const maxAngle = Math.PI * 2 * 9 / 8;

	return emitSvg( xmlEmitter => {
		for( let f=0; f<frameCount; ++f ) {
			const angle = minAngle + f / (frameCount-1) * (maxAngle - minAngle);
			xmlEmitter.emit(svgTransformed(`translate(${knobCX}, ${f * frameHeight + knobCY})`, knobSvg(knobDiameter, angle)));
		}
		return Promise.resolve();
	}, {size: imageSize, bounds: imageBounds}, emitter);
}

interface TextWriter {
	write(text:string):Promise<unknown>;
}

async function openTextWriter(file:string) : Promise<TextWriter & Deno.Closer> {
	await fsutil.mkParentDirs(file);
	await fsutil.makeRemoved(file, {recursive:true});
	const writer = await Deno.open(file, {createNew:true, write: true});
	const textEncoder = new TextEncoder();
	return {
		write(text:string) {
			return writer.write(textEncoder.encode(text));
		},
		close() : void {
			return writer.close();
		}
	}
}

function textFileBuildRule(emittable:(emitter:TextEmitter)=>Promise<void>) : BuildRule {
	return {
		async invoke(ctx:BuildContext) {
			const textWriter = await openTextWriter(ctx.targetName);
			try {
				let writePromise:Promise<unknown> = Promise.resolve();
				const emitter = (text:string) => {
					writePromise = writePromise.then(() => textWriter.write(text));
				};
				await emittable(emitter);
				await writePromise;
			} finally {
				textWriter.close();
			}
		}
	}
}

function deleteBeforeBuild(bf:BuildFunction) : BuildFunction {
	return async (ctx:BuildContext) => {
		await fsutil.makeRemoved(ctx.targetName);
		return bf(ctx);
	}
}

function svgToPngCmd(svgFile:string, pngFile:string, targetSize:RectangleSize<number>) {
	return [...BATIK_RASTERIZER_CMD,svgFile,"-w",""+targetSize.width,"-h",""+targetSize.height,"-d",pngFile];
}

function svgRasterizationBuildRule(name:string, targetSize:RectangleSize<number>) : BuildRule {
	const inputSvgFile = `src/gen/svg/${name}.svg`;
	return {
		prereqs: [inputSvgFile, "src/images", "../panel-designs/front-panel-with-svg-filters.svg"],
		cmd: svgToPngCmd("tdb:prereq","tdb:target", targetSize),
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
buildMutex.logger = new PrefixLogger("P0020 build mutex:", console);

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

interface WidgetGraphicInfo {
	frameCount: number,
	panelSize: RectangleSize<ComplexAmount>,
}
const smallKnobGraphic : WidgetGraphicInfo = {
	frameCount: 64,
	panelSize: {
		width: {"reasonldpx": {numerator: 20, denominator: 1}},
		height: {"reasonldpx": {numerator: 20, denominator: 1}},
	}
}
const knobGraphic : WidgetGraphicInfo = {
	frameCount: 64,
	panelSize: {
		width: {"reasonldpx": {numerator: 50, denominator: 1}},
		height: {"reasonldpx": {numerator: 50, denominator: 1}},
	}
}
function filmstripSize(graphicInfo:WidgetGraphicInfo) : RectangleSize<ComplexAmount> {
	return {
		width: graphicInfo.panelSize.width,
		height: camt.scale(graphicInfo.panelSize.height, graphicInfo.frameCount)
	}
}

function linkFrom(source:string) : BuildRule {
	return {
		prereqs: [source],
		invoke: async (ctx:BuildContext) => {
			await fsutil.makeRemoved(ctx.targetName);
			return Deno.link(source, ctx.targetName)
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

function linkRules(toBecopied:string[]) : {[name:string]: BuildRule} {
	const rules : {[name:string]: BuildRule} = {};
	for(const name of toBecopied) {
		rules[name] = linkFrom(`${JUKEBOX_SDK_DIR}/Examples/SimpleInstrument/${name}`);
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

const brb = new BuildRuleBuilder();

brb.addSvgTarget("src/gen/svg/front.svg", textFileBuildRule((emitter:TextEmitter) => emitXml(frontPanelSvg(REASON_RACK_DIMS.PANEL_1U), emitter))),
brb.addSvgTarget("src/gen/svg/front-folded.svg", textFileBuildRule((emitter:TextEmitter) => emitXml(frontFoldedPanelSvg(), emitter))),
brb.addSvgTarget("src/gen/svg/back.svg", textFileBuildRule((emitter:TextEmitter) => emitXml(backPanelSvg(REASON_RACK_DIMS.PANEL_1U, REASON_RACK_DIMS.BACK_1U), emitter))),
brb.addSvgTarget("src/gen/svg/back-folded.svg", textFileBuildRule((emitter:TextEmitter) => emitXml(backFoldedPanelSvg(), emitter))),
brb.addSvgTarget("src/gen/svg/knob.svg", textFileBuildRule((emitter:TextEmitter) => emitKnobSvg(knobGraphic.panelSize, inches(1), knobGraphic.frameCount, emitter))),
brb.addSvgTarget("src/gen/svg/small-knob.svg", textFileBuildRule((emitter:TextEmitter) => emitKnobSvg(smallKnobGraphic.panelSize, inches(0.5), knobGraphic.frameCount, emitter))),

brb.addRules({
	"GUI2D/front.png": svgRasterizationBuildRule("front", decodeComplexSize(REASON_RACK_DIMS.PANEL_1U, REASON_HD_PIXEL, REASON_UNIT_TABLE)),
	"GUI2D/front-folded.png": svgRasterizationBuildRule("front-folded", decodeComplexSize(REASON_RACK_DIMS.PANEL_FOLDED, REASON_HD_PIXEL, REASON_UNIT_TABLE)),
	"GUI2D/back.png": svgRasterizationBuildRule("back", decodeComplexSize(REASON_RACK_DIMS.PANEL_1U, REASON_HD_PIXEL, REASON_UNIT_TABLE)),
	"GUI2D/back-folded.png": svgRasterizationBuildRule("back-folded", decodeComplexSize(REASON_RACK_DIMS.PANEL_FOLDED, REASON_HD_PIXEL, REASON_UNIT_TABLE)),
	"GUI2D/knob.png": svgRasterizationBuildRule("knob", decodeComplexSize(filmstripSize(knobGraphic), REASON_HD_PIXEL, REASON_UNIT_TABLE)),
	"GUI2D/small-knob.png": svgRasterizationBuildRule("small-knob", decodeComplexSize(filmstripSize(smallKnobGraphic), REASON_HD_PIXEL, REASON_UNIT_TABLE)),
	...linkRules(gui2dFilesToCopyFromExample),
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
			"GUI2D/front.png",
			"GUI2D/front-folded.png",
			"GUI2D/back.png",
			"GUI2D/back-folded.png",
			"GUI2D/knob.png",
			"GUI2D/small-knob.png",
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
		cmd: [PYTHON_EXE, BUILD45_PY, "local45", "Testing"],
		buildFunctionTransformer: buildMutexer,
	},
	[UNIVERSAL45_PATH]: {
		prereqs: join(["GUI2D", "info.lua", "motherboard_def.lua", "realtime_controller.lua", "Resources"], rackPluginPrereqs),
		cmd: [PYTHON_EXE, BUILD45_PY, "universal45"],
		buildFunctionTransformer: buildMutexer,
	},

	// Phony targets for convenience
	"run-re2drender": {
		// Note lack of prereqs!
		cmd: [RE2DRENDER_EXE, "GUI2D", "GUI"],
		buildFunctionTransformer: buildMutexer,
	},
	"generate-svgs": {
		prereqs: brb.svgTargetNames
	},
	"local45": {
		prereqs: [LOCAL45_PATH]
	},
	"universal45": {
		prereqs: [UNIVERSAL45_PATH]
	}
});

const builder = new Builder({
	logger: new PrefixLogger("P0020 builder:", console),
	rules: brb.rules,
	globalPrerequisiteNames: ["make.ts"],
	defaultTargetNames: ["local45", "universal45"],
});

Deno.exit(await builder.processCommandLine(Deno.args));
