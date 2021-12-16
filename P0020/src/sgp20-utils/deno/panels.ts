// I am dumping code shared between P0020 sub-projects
// relating to panel graphics in here.
// - TOGoS, 2021-12-13

import ComplexAmount, * as camt from 'SGP0019PACKAGES/tddims@0.1/ComplexAmount.ts';
import Unit, { UnitTable } from 'SGP0019PACKAGES/tddims@0.1/Unit.ts';
import { INCH, inches, distanceUnits } from 'SGP0019PACKAGES/tddims@0.1/units.ts';
export { INCH, inches } from 'SGP0019PACKAGES/tddims@0.1/units.ts';
import PrettyXMLEmitter, { XMLElement, XMLNode } from '../../../../P0019/src/sgutils/deno/prettyxmlemitter.ts';
import * as fsutil from '../../../src/sgp20-utils/deno/FSUtil.ts';


//// Units

export const REASON_HD_PIXEL : Unit = {
	unitValue: {numerator: 889, denominator: 6900000},
	name: "reason-rack-hd-pixel",
	abbreviation: "reasonhdpx",
	aliases: ["reasonhdpx"]
};

export const REASON_LD_PIXEL : Unit = {
	unitValue: {numerator: 889, denominator: 1380000},
	name: "reason-rack-ld-pixel",
	abbreviation: "reasonldpx",
	aliases: ["reasonldpx"]
};


export const SGVST_PIXEL : Unit = {
	// 1/72 inch.  Close to to VCV Rack's 75, but divisible by 2*2*2 * 3*3 instead of 3 and 5*5
	unitValue: {numerator: 127, denominator: 360000},
	name: "sg-vst-pixel",
	abbreviation: "sgvstpx",
	aliases: ["sg-vst-pixel", "sgvstpx"]
};

export const SGP20_DISTANCE_UNITS : UnitTable = {
	"reason-rack-hd-pixel": REASON_HD_PIXEL,
	"reason-rack-ld-pixel": REASON_LD_PIXEL,
	"sg-vst-pixel": SGVST_PIXEL,
	...distanceUnits
};

export function decodeDistance(amount:ComplexAmount, unit:Unit) : number {
	return camt.decode(amount, unit, SGP20_DISTANCE_UNITS);
}
export function decodeVector2d(vect:Vector2D<ComplexAmount>, unit:Unit) : Vector2D<number> {
	return {
		x: decodeDistance(vect.x, unit),
		y: decodeDistance(vect.y, unit),
	};
}
export function decodeRectangle(rect:Rectangle<ComplexAmount>, unit:Unit) : Rectangle<number> {
	return {
		minX: decodeDistance(rect.minX, unit),
		minY: decodeDistance(rect.minY, unit),
		maxX: decodeDistance(rect.maxX, unit),
		maxY: decodeDistance(rect.maxY, unit),
	};
}

export function decodeRectangleSize(rect:RectangleSize<ComplexAmount>, unit:Unit) : RectangleSize<number> {
	return {
		width: decodeDistance(rect.width, unit),
		height: decodeDistance(rect.height, unit),
	};
}


//// 2D vectors, etc

export interface Vector2D<N> {
	x: N, y: N
}

export interface RectangleSize<N> {
	width: N;
	height: N;
}

export interface Rectangle<N> {
	minX: N; minY: N;
	maxX: N; maxY: N;
}

//// Complex conversion

export function decodeComplexVector2D(vect:Vector2D<ComplexAmount>, unit:Unit, unitTable:UnitTable=SGP20_DISTANCE_UNITS) : Vector2D<number> {
	return {
		x: camt.decode(vect.x, unit, unitTable),
		y: camt.decode(vect.y, unit, unitTable),
	}
}

//// Color stuff

/**
 * Red, green, blue, and alpha values, stored as intensity.
 * You must apply a transfer function (approximated by linearToSrgb)
 * to get 0-255 RGB values.
*/
export interface SurfaceColor {
	r:number, g:number, b:number, a:number
}
function linearToSrgb(i:number):number {
	const c = Math.pow(i, 0.45);
	if( c > 1 ) return 255;
	return (c*255)|0;
}
export function scaleSurfaceColorBrightness(c:SurfaceColor, s:number) : SurfaceColor {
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
export function surfaceColorToSvgFillAttrs(c:SurfaceColor) : {"fill": string, "fill-opacity": string} {
	return {
		"fill": `#${mex(c.r)}${mex(c.g)}${mex(c.b)}`,
		"fill-opacity": ""+c.a
	};
}

export function encodeStyleAttr(cssAttrs:{[k:string]: string|number}):string {
	const p = [];
	for( const k in cssAttrs ) {
		p.push(`${k}:${cssAttrs[k]}`);
	}
	return p.join('; ');
}

//// SVG Generation

// TTSGCG's path representations are better lol
export class PathBuilder {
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

type Radians = number;

export interface SVGOptions {
	size: RectangleSize<ComplexAmount>,

	// Viewbox bounds and distance unit
	bounds: Rectangle<number>,
	distanceUnit: Unit
}

export function svg(opts:SVGOptions, children:XMLElement[]=[]) : XMLElement {
	const bounds = opts.bounds;
	// For now, always use inches for the outer size,
	// because we have to pick something.
	// opts.dimensionUnit refers to the viewbox units,
	// which might be some non-standard thing that we can't include in our width attribute.
	const widthIn = decodeDistance(opts.size.width, INCH);
	const heightIn = decodeDistance(opts.size.height, INCH);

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

export function svgDefs(children:XMLElement[]) : XMLElement {
	return {
		name: "defs",
		children
	};
}

export function svgTransformed(transform:string, transformed:XMLElement[]) : XMLElement {
	return {
		name: "g",
		attributes: {
			transform
		},
		children: transformed
	}
}
export function svgTranslated(t:Vector2D<number>, transformed:XMLElement[]) : XMLElement {
	return svgTransformed(`translate(${t.x}, ${t.y})`, transformed);
}

/** Return SVG XML representing the knob and its shadow, centered at 0,0 */
export function knobSvg(knobDiameter:ComplexAmount, angle:Radians, distanceUnit:Unit) : XMLElement[] {
	const knobDiam = decodeDistance(knobDiameter, distanceUnit);
	const knobRad = knobDiam / 2;

	return [
		{
			name: "circle",
			attributes: {
				"cx": knobRad/8,
				"cy": knobRad/5,
				"r": knobRad,
				...surfaceColorToSvgFillAttrs(P0020_SHADOW_COLOR),
			}
		},
		{
			name: "circle",
			attributes: {
				"stroke": "black",
				"fill": "silver",
				"stroke-width": decodeDistance(inches(0.01), distanceUnit),
				"r": knobRad,
			}
		},
		{
			name: "line",
			attributes: {
				"stroke": "black",
				"stroke-width": decodeDistance(inches(0.1), distanceUnit),
				"x1": 0, "y1": 0,
				"x2": knobRad*Math.cos(angle),
				"y2": knobRad*Math.sin(angle),
			}
		}
	]
}

export function panelShapeSvg(panelShape:PanelShape, unit:Unit, attrs:{[name:string]: string|number}={}) : XMLElement {
	const bounds = decodeRectangle(panelShape.bounds, unit);

	const pb = new PathBuilder();
	// Offset to make all numbers positive so that filters work!
	pb.offset = {x: -bounds.minX, y: -bounds.minY};
	pb.rectangle(bounds, decodeDistance(panelShape.cornerRadius, unit));

	for( const holeSet of panelShape.holeSets ) {
		const holeBounds = decodeRectangle(holeSet.bounds, unit);
		const rx = decodeDistance(holeSet.cornerRadius, unit);
		for( const holePos of holeSet.positions ) {
			const pos = decodeVector2d(holePos, unit);
			pb.offset = {x: pos.x - bounds.minX, y: pos.y - bounds.minY};
			pb.rectangle(holeBounds, rx);
		}
	}

	return {
		name: "path",
		attributes: {
			"transform": `translate(${bounds.minX} ${bounds.minY})`, // compensate for offset
			"d": pb.toD(),
			"fill-rule": "evenodd",
			...attrs,
		}
	}
}


export async function filmstripSvg(filmstripInfo:WidgetFilmstripInfo, frameGenerator: (value:number, distanceUnit:Unit) => Promise<XMLElement[]>, distanceUnit:Unit) : Promise<XMLElement> {
	const frameCount = filmstripInfo.frameCount;
	const imageSize:RectangleSize<ComplexAmount> = {
		width: filmstripInfo.frameSize.width,
		height: camt.scale(filmstripInfo.frameSize.height, frameCount)
	};
	const frameWidth = decodeDistance(filmstripInfo.frameSize.width, distanceUnit);
	const frameHeight = decodeDistance(filmstripInfo.frameSize.height, distanceUnit);
	const stripHeight = decodeDistance(imageSize.height, distanceUnit)
	const imageBounds : Rectangle<number> = {
		minX: 0, minY: 0,
		maxX: frameWidth, maxY: stripHeight,
	}
	const cx = frameWidth/2;
	const cy = frameHeight/2;

	const children = [];
	for( let f=0; f<frameCount; ++f ) {
		const value = filmstripInfo.minValue + f / (frameCount-1) * (filmstripInfo.maxValue - filmstripInfo.minValue);
		children.push(svgTransformed(`translate(${cx}, ${f * frameHeight + cy})`, await frameGenerator(value, distanceUnit)));
	}
	return svg({size: imageSize, bounds: imageBounds, distanceUnit}, children);
}

export function xmlBlob(element:XMLElement) : Blob {
	const textEncoder = new TextEncoder();
	const chunks : ArrayBuffer[] = [];
	const emitter = new PrettyXMLEmitter(str => {
		chunks.push(textEncoder.encode(str));
	}, { pretty: true });
	emitter.emit(element);
	return new Blob(chunks);
}

type FilePath = string;

export async function mkdirAndWriteFile( path:FilePath, writable:Blob ) : Promise<void> {
	await fsutil.mkParentDirs(path);
	await fsutil.makeRemoved(path); // I prefer to replace rather than to truncate!
	const outStream = await Deno.open(path, {
		write: true,
		createNew: true,
	});
	try {
		const stream = writable.stream();
		const reader = stream.getReader();
		try {
			let res;
			while( !(res = await reader.read()).done ) {
				if( res.value ) await outStream.write(res.value);
			}
		} finally {
			await reader.cancel();
		}
	} finally {
		outStream.close();
	}
}

export function mkdirAndWriteXmlFile(path:string, xml:XMLElement) : Promise<void> {
	return mkdirAndWriteFile(path, xmlBlob(xml));
}

//// Read some XML

import * as rdfxml from '../../../../P0019/src/sgutils/deno/rdfxml.ts';

export function loadSvgDefs(element:XMLElement, into:XMLNode[]) {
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
				loadSvgDefs(subElement, into);
			}
		}
	}
}

export async function loadSvgDefsFrom(file:string) : Promise<XMLElement[]> {
	const text = await Deno.readTextFile(file);
	const root = rdfxml.parseXmlNode(text, {filename:file, lineNumber:1, columnNumber:1}, {trimWhitespace: true});
	const defs : XMLElement[] = [];
	if( typeof(root) == 'object' ) {
		loadSvgDefs(root, defs);
	}
	return defs;
}

////

// For now all holes are rounded rectangles!
// TTSGCG's approach, where you can apply a bunch of arbitrary transforms
// to a bunch of arbitrary shapes would probably be better!
export interface HoleSet<N> {
	positions: Vector2D<N>[],
	bounds: Rectangle<N>,
	cornerRadius: N,
}

export interface PanelShape {
	bounds: Rectangle<ComplexAmount>,
	cornerRadius: ComplexAmount,
	holeSets: HoleSet<ComplexAmount>[]
}

export interface WidgetGraphicInfo {
	frameSize: RectangleSize<ComplexAmount>,
}

export interface WidgetFilmstripInfo extends WidgetGraphicInfo {
	frameCount: number,
	minValue: number,
	maxValue: number,
}

export function filmstripSize(graphicInfo:WidgetFilmstripInfo) : RectangleSize<ComplexAmount> {
	return {
		width: graphicInfo.frameSize.width,
		height: camt.scale(graphicInfo.frameSize.height, graphicInfo.frameCount)
	}
}


//// P0020 configuration

export const P0020_FRONT_COLOR : SurfaceColor = {r:0.20, g:0.25, b:0.20, a:1.0};
export const P0020_FRONT_SUBPANEL_COLOR : SurfaceColor = scaleSurfaceColorBrightness(P0020_FRONT_COLOR, 1.25);
export const P0020_BACK_COLOR : SurfaceColor = scaleSurfaceColorBrightness(P0020_FRONT_COLOR, 0.625);
/** Color of widget shadows on panels */
export const P0020_SHADOW_COLOR : SurfaceColor = {r:0, g:0, b:0, a:1/6};
