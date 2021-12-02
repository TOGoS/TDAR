//import Builder, {BuildContext, BuildFunction, BuildFunctionTransformer, BuildRule} from '../../../TDBuilder/Builder.ts';
//import * as fsutil from '../../../TDBuilder/FSUtil.ts';
import Builder, {BuildContext, BuildFunction, BuildFunctionTransformer, BuildRule} from 'https://deno.land/x/tdbuilder@0.5.6/Builder.ts';
import * as fsutil from 'https://deno.land/x/tdbuilder@0.5.6/FSUtil.ts';
import Logger, {NULL_LOGGER} from 'https://deno.land/x/tdbuilder@0.5.6/Logger.ts';
import Unit, {UnitTable} from '../../P0019/src/sgutils/deno/tddims/Unit.ts';
import {INCH, distanceUnits, inches} from '../../P0019/src/sgutils/deno/tddims/units.ts';
import ComplexAmount, {decodeComplexAmount, scaleComplexAmount} from '../../P0019/src/sgutils/deno/tddims/ComplexAmount.ts';
import PrettyXMLEmitter, {XMLElement} from '../../P0019/src/sgutils/deno/prettyxmlemitter.ts';

const BATIK_RASTERIZER_EXE = Deno.env.get("BATIK_EXE");
const BATIK_RASTERIZER_JAR = Deno.env.get("BATIK_RASTERIZER_JAR") ?? "(please set BATIK_RASTERIZER_JAR)";
const JAVA_EXE = Deno.env.get("JAVA_EXE") ?? "java";
const BATIK_RASTERIZER_CMD : string[] = BATIK_RASTERIZER_EXE ? [BATIK_RASTERIZER_EXE] : [JAVA_EXE, "-jar", BATIK_RASTERIZER_JAR];
const RE2DRENDER_EXE = Deno.env.get("RE2DRENDER_EXE") ?? "(please set RE2DRENDER_EXE)";
const PYTHON_EXE = Deno.env.get("PYTHON_EXE") ?? "python";
const BUILD45_PY = "../../P0015/scripts/build45.py";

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


const A_UNIT_TABLE : UnitTable = {
	"reason-rack-hd-pixel": REASON_HD_PIXEL,
	"reason-rack-ld-pixel": REASON_LD_PIXEL,
	...distanceUnits
};

interface PanelSize {
	width: ComplexAmount,
	height: ComplexAmount
}

interface PanelPixelSize {
	width: number,
	height: number
}

const REASON_RACK_DIMS : {[k:string]: PanelSize} = {
	PANEL_1U: {
		width: {"reason-rack-hd-pixel": {numerator:3770, denominator:1}},
		height: {"reason-rack-hd-pixel": {numerator:345, denominator:1}},
	},
	BACK_1U: {
		width: {"reason-rack-hd-pixel": {numerator:688 * 5, denominator:1}},
		height: {"reason-rack-hd-pixel": {numerator:345 * 1, denominator:1}},
	},
	PANEL_2U: {
		width: {"reason-rack-hd-pixel": {numerator:3770, denominator:1}},
		height: {"reason-rack-hd-pixel": {numerator:345 * 2, denominator:1}},
	},
	BACK_2U: {
		width: {"reason-rack-hd-pixel": {numerator:688 * 5, denominator:1}},
		height: {"reason-rack-hd-pixel": {numerator:345 * 2, denominator:1}},
	}
};

interface SurfaceColor {
	r:number, g:number, b:number, a:number
}

function clamp(n:number, min:number, max:number) {
	return Math.max(Math.min(max,n),min);
}

const CC_0 = '0'.charCodeAt(0);
const CC_A_MINUS_10 = 'A'.charCodeAt(0) - 10;
function hexDigit(n:number) : string {
	n = n & 0xF;
	return String.fromCharCode(n + (n < 10 ? CC_0 : CC_A_MINUS_10));
}
function mex(c:number) {
	c = clamp(c * 255, 0, 255);
	return hexDigit(c/16) + hexDigit(c);
}

/*
function surfaceColorToSvgFill(c:SurfaceColor) : string {
	// Batik no likey rgba(...): "The "fill" property does not support function values."
	//return 'rgba('+Math.round(c.r*256)+','+Math.round(c.g*256)+','+Math.round(c.b*256)+','+c.a+')';
	return `#${mex(c.r)}${mex(c.g)}${mex(c.b)}${mex(c.a)}`
}
*/
function surfaceColorToSvgFillAttrs(c:SurfaceColor) : {"fill": string, "fill-opacity": string} {
	return {
		"fill": `#${mex(c.r)}${mex(c.g)}${mex(c.b)}`,
		"fill-opacity": ""+c.a
	};
}

const P0020_FRONT_COLOR : SurfaceColor = {r:0.5, g:0.5, b:0.5, a:1.0};
const P0020_BACK_COLOR : SurfaceColor = {r:0.4, g:0.4, b:0.4, a:1.0};
/** Color of widget shadows on panels */
const P0020_SHADOW_COLOR : SurfaceColor = {r:0, g:0, b:0, a:1/6};

function decodeComplexSize(size:PanelSize, unit:Unit) : PanelPixelSize {
	return {
		width: decodeComplexAmount(size.width, unit, A_UNIT_TABLE),
		height: decodeComplexAmount(size.height, unit, A_UNIT_TABLE),
	};
}

function getInches(amount:ComplexAmount) : number {
	return decodeComplexAmount(amount, INCH, A_UNIT_TABLE);
}

type TextEmitter = (text:string)=>unknown;
type PrettyXMLEmittable = (xmlEmitter:PrettyXMLEmitter) => Promise<void>;

interface SVGOptions {
	size: PanelSize
	centered?: boolean
}

async function emitSvg(content:PrettyXMLEmittable, opts:SVGOptions, emitter:TextEmitter) : Promise<void> {
	const widthIn = getInches(opts.size.width);
	const heightIn = getInches(opts.size.height);
	const halfWidthIn = widthIn/2;
	const halfHeightIn = heightIn/2;
	const xmlEmitter = new PrettyXMLEmitter(emitter, {pretty: true});	
	emitter('<?xml version="1.0" standalone="no"?>\n');
	xmlEmitter.openElement("svg", {
		"xmlns": "http://www.w3.org/2000/svg",
		"xmlns:xlink": "http://www.w3.org/1999/xlink",
		"width": `${widthIn}in`,
		"height": `${heightIn}in`,
		"viewBox": `${opts.centered ? -halfWidthIn : 0} ${opts.centered ? -halfHeightIn : 0} ${widthIn} ${heightIn}`
	});
	await content(xmlEmitter);
	xmlEmitter.closeElement("svg");
	xmlEmitter.endFile();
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

function generateFrontPanelSvg(panelSize:PanelSize, emitter:TextEmitter) : Promise<void> {
	const widthIn = getInches(panelSize.width);
	const heightIn = getInches(panelSize.height);
	const halfWidthIn = widthIn/2;
	const halfHeightIn = heightIn/2;

	const mountingHoleSvg : XMLElement = {
		name: "rect",
		attributes: {
			"fill": "black",
			"x": "-0.25", "y": "-0.125",
			"width": "0.5",
			"height": "0.25",
			"rx": "0.125"
		},
		children: [],
	}

	return emitSvg( xmlEmitter => {
		xmlEmitter.openElement("defs");
		xmlEmitter.emit({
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
		});
		xmlEmitter.emit({
			name: "g",
			attributes: {
				id: "mounting-hole",
			},
			children: [mountingHoleSvg]
		});
		xmlEmitter.closeElement("defs");
		xmlEmitter.openElement("g");
		xmlEmitter.openElement("rect", {
			"x": -halfWidthIn, "y": -halfHeightIn,
			"width": widthIn, "height": heightIn,
			"rx": "0.125",
			...surfaceColorToSvgFillAttrs(P0020_FRONT_COLOR),
			"stroke": "black", "stroke-width": "0.01",
		}, true);
		xmlEmitter.emit({
			name: "text",
			attributes: {
				x: -8.5, y: -0.325,
				style: "font-family: Arial Black; font-size:0.5; fill:white; opacity:0.75; stroke:none",
			},
			children: ["SG-P20-R"],
		})
		const corners = [[-1,-1],[+1,-1],[-1,+1],[+1,+1]];
		for( const ci in corners) {
			const corner = corners[ci];
			const pos = [corner[0]*(19-5/8)/2, corner[1]*(halfHeightIn-0.25)];
			xmlEmitter.openElement("use",{
				"xlink:href": "#mounting-hole",
				x: pos[0], y: pos[1]
			}, true);
			xmlEmitter.emit({
				name: "circle",
				attributes: {
					"r": 0.35/2,
					"cx": pos[0]+0.01, "cy": pos[1]+0.02,
					...surfaceColorToSvgFillAttrs(P0020_SHADOW_COLOR),
				}
			});
			xmlEmitter.emit({
				name: "circle",
				attributes: {
					"fill": "url(#screw-gradient)",
					"stroke": "black",
					"stroke-width": "0.01",
					"r": 0.35/2,
					"cx": pos[0], "cy": pos[1],
				}
			});
			xmlEmitter.emit({
				name: "g",
				attributes: {
					"transform": `translate(${pos[0]}, ${pos[1]}) rotate(${+ci * 78 + 12})`
				},
				children: [
					{
						name: "line",
						attributes: {
							"stroke": "black",
							"stroke-opacity": 0.5,
							"stroke-width": 0.05,
							"x1": -0.1, "x2": 0.1,
							"y1": 0, "y2": 0,
						}
					},
					{
						name: "line",
						attributes: {
							"stroke": "black",
							"stroke-opacity": 0.5,
							"stroke-width": 0.05,
							"y1": -0.1, "y2": 0.1,
							"x1": 0, "x2": 0,
						}
					}
				]
			});
		}
		xmlEmitter.closeElement("g");
		return Promise.resolve();
	}, {size: panelSize, centered: true}, emitter);
}

function generateBackPanelSvg(imageSize:PanelSize, panelSize:PanelSize, emitter:TextEmitter) : Promise<void> {
	const imageSizeIn = decodeComplexSize(imageSize, INCH);

	const panelWidthIn = getInches(panelSize.width);
	const panelHeightIn = getInches(panelSize.height);
	const panelHalfWidthIn = panelWidthIn/2;
	const panelHalfHeightIn = panelHeightIn/2;

	return emitSvg( xmlEmitter => {
		xmlEmitter.openElement("defs");
		xmlEmitter.closeElement("defs");
		xmlEmitter.openElement("g");

		xmlEmitter.openElement("image", {
			"x": -imageSizeIn.width/2, "y": -imageSizeIn.height/2,
			"width": imageSizeIn.width, "height": imageSizeIn.height,
			"xlink:href": "../../../src/images/back-edging.png",
		}, true);
		xmlEmitter.openElement("image", {
			"x": -imageSizeIn.width/2, "y": -imageSizeIn.height/2,
			"width": imageSizeIn.width, "height": imageSizeIn.height,
			"xlink:href": "../../../src/images/back-rails+blackness.png",
		}, true);
		xmlEmitter.openElement("image", {
			"x": -imageSizeIn.width/2, "y": -imageSizeIn.height/2,
			"width": imageSizeIn.width, "height": imageSizeIn.height,
			"xlink:href": "../../../src/images/back-shadows.png",
		}, true);

		xmlEmitter.openElement("rect", {
			"x": -panelHalfWidthIn, "y": -panelHalfHeightIn,
			"width": panelWidthIn, "height": panelHeightIn,
			"rx": "0.125",
			...surfaceColorToSvgFillAttrs(P0020_BACK_COLOR),
			"stroke": "black", "stroke-width": "0.01",
		}, true);
		xmlEmitter.closeElement("g");
		return Promise.resolve();
	}, {size: imageSize, centered: true}, emitter);
}

function generateKnobSvg(controlArea:PanelSize, knobDiameter:ComplexAmount, frameCount:number, emitter:TextEmitter) : Promise<void> {
	const imageSize:PanelSize = {
		width: controlArea.width,
		height: scaleComplexAmount(controlArea.height, frameCount)
	};
	const knobCX = decodeComplexAmount(controlArea.width, INCH, A_UNIT_TABLE)/2;
	const knobCY = decodeComplexAmount(controlArea.height, INCH, A_UNIT_TABLE)/2;
	const frameHeight = decodeComplexAmount(controlArea.height, INCH, A_UNIT_TABLE);
	const knobDiamIn = decodeComplexAmount(knobDiameter, INCH, A_UNIT_TABLE);
	const knobRadIn = knobDiamIn / 2;

	const minAngle = Math.PI * 2 * 3 / 8;
	const maxAngle = Math.PI * 2 * 9 / 8;

	return emitSvg( xmlEmitter => {
		for( let f=0; f<frameCount; ++f ) {
			const angle = minAngle + f / (frameCount-1) * (maxAngle - minAngle);
			xmlEmitter.emit(svgTransformed(`translate(${knobCX}, ${f * frameHeight + knobCY})`, [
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
			]));
		}
		return Promise.resolve();
	}, {size: imageSize}, emitter);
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

//// Duplicate some command-running stuff

function deleteBeforeBuild(bf:BuildFunction) : BuildFunction {
	return async (ctx:BuildContext) => {
		await fsutil.makeRemoved(ctx.targetName);
		return bf(ctx);
	}
}

function svgToPngCmd(svgFile:string, pngFile:string, targetSize:PanelPixelSize) {
	return [...BATIK_RASTERIZER_CMD,svgFile,"-w",""+targetSize.width,"-h",""+targetSize.height,"-d",pngFile];
}

function svgRasterizationBuildRule(name:string, targetSize:PanelPixelSize) : BuildRule {
	const inputSvgFile = `src/gen/svg/${name}.svg`;
	return {
		prereqs: [inputSvgFile, "src/images"],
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
	panelSize: PanelSize,
}
const knobGraphic : WidgetGraphicInfo = {
	frameCount: 64,
	panelSize: {
		width: {"reasonldpx": {numerator: 42, denominator: 1}},
		height: {"reasonldpx": {numerator: 42, denominator: 1}},
	}
}
function filmstripSize(graphicInfo:WidgetGraphicInfo) : PanelSize {
	return {
		width: graphicInfo.panelSize.width,
		height: scaleComplexAmount(graphicInfo.panelSize.height, graphicInfo.frameCount)
	}
}

const builder = new Builder({
	logger: new PrefixLogger("P0020 builder:", console),
	rules: {
		"src/gen/svg/front.svg": textFileBuildRule((emitter:TextEmitter) => generateFrontPanelSvg(REASON_RACK_DIMS.PANEL_1U, emitter)),
		"src/gen/svg/back.svg": textFileBuildRule((emitter:TextEmitter) => generateBackPanelSvg(REASON_RACK_DIMS.PANEL_1U, REASON_RACK_DIMS.BACK_1U, emitter)),
		"src/gen/svg/knob.svg": textFileBuildRule((emitter:TextEmitter) => generateKnobSvg(knobGraphic.panelSize, inches(1), knobGraphic.frameCount, emitter)),
		"GUI2D/front.png": svgRasterizationBuildRule("front", decodeComplexSize(REASON_RACK_DIMS.PANEL_1U, REASON_HD_PIXEL)),
		"GUI2D/back.png": svgRasterizationBuildRule("back", decodeComplexSize(REASON_RACK_DIMS.PANEL_1U, REASON_HD_PIXEL)),
		"GUI2D/knob.png": svgRasterizationBuildRule("knob", decodeComplexSize(filmstripSize(knobGraphic), REASON_HD_PIXEL)),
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
			prereqs: ["GUI2D/front.png", "GUI2D/back.png", "GUI2D/knob.png"],
		},
		"run-re2drender": {
			cmd: [RE2DRENDER_EXE, "GUI2D", "GUI"],
			buildFunctionTransformer: buildMutexer,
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
		"local45": {
			prereqs: [LOCAL45_PATH]
		},
		"universal45": {
			prereqs: [UNIVERSAL45_PATH]
		}
	},
	globalPrerequisiteNames: ["make.ts"],
	defaultTargetNames: ["local45", "universal45"],
});

Deno.exit(await builder.processCommandLine(Deno.args));
