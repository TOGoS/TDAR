//import Builder, {BuildRule, BuildContext} from '../../../TDBuilder/Builder.ts';
//import * as fsutil from '../../../TDBuilder/FSUtil.ts';
import Builder, {BuildRule, BuildContext} from 'https://deno.land/x/tdbuilder@0.3.6/Builder.ts';
import Logger, {NULL_LOGGER} from 'https://deno.land/x/tdbuilder@0.3.6/Logger.ts';
import * as fsutil from 'https://deno.land/x/tdbuilder@0.3.6/FSUtil.ts';
import Unit, {UnitTable} from '../../P0019/src/sgutils/deno/tddims/Unit.ts';
import {INCH, distanceUnits} from '../../P0019/src/sgutils/deno/tddims/units.ts';
import ComplexAmount, {decodeComplexAmount} from '../../P0019/src/sgutils/deno/tddims/ComplexAmount.ts';
import PrettyXMLEmitter from '../../P0019/src/sgutils/deno/prettyxmlemitter.ts';

const DENO_EXE = Deno.execPath();
const GM_EXE = Deno.env.get("GM_EXE") || "gm.cmd";
const RE2DRENDER_EXE = Deno.env.get("RE2DRENDER_EXE") || "PLEASE_SET_RE2DRENDER_EXE";
const PYTHON_EXE = Deno.env.get("PYTHON_EXE") || "python";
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
	unitValue: {numerator: 889, denominator: 8700000},
	name: "reason-rack-hd-pixel",
	abbreviation: "reasonhdpx",
	aliases: ["reasonhdpx"]
};

const A_UNIT_TABLE : UnitTable = {
	"reason-rack-hd-pixel": REASON_HD_PIXEL,
	...distanceUnits
};

interface PanelSize {
	width: ComplexAmount,
	height: ComplexAmount
}

const REASON_RACK_DIMS : {[k:string]: PanelSize} = {
	FRONT: {
		width: {"reason-rack-hd-pixel": {numerator:3770, denominator:1}},
		height: {"reason-rack-hd-pixel": {numerator:345, denominator:1}},
	}
};

function getInches(amount:ComplexAmount) : number {
	return decodeComplexAmount(amount, INCH, A_UNIT_TABLE);
}

function generatePanelSvg(panelSize:PanelSize, emitter:(text:string)=>unknown) {
	const widthIn = getInches(panelSize.width);
	const heightIn = getInches(panelSize.height);
	const halfWidthIn = widthIn/2;
	const halfHeightIn = heightIn/2;

	const xmlEmitter = new PrettyXMLEmitter(emitter, {pretty: true});
	emitter('<?xml version="1.0" standalone="no"?>\n');
	xmlEmitter.openElement("svg", {
		"xmlns": "http://www.w3.org/2000/svg",
		"width": `${widthIn}in`,
		"height": `${heightIn}in`,
		"viewBox": `-${halfWidthIn} -${halfHeightIn} ${widthIn} ${heightIn}`
	});
	xmlEmitter.openElement("defs");
	xmlEmitter.openElement("rect", {
		"id": "mounting-hole",
		"fill": "black",
		"x": "-0.25", "y": "-0.125",
		"width": "0.5",
		"height": "0.25",
		"rx": "0.125"
	}, true);
	xmlEmitter.closeElement("defs");
	xmlEmitter.openElement("g");
	xmlEmitter.openElement("rect", {
		"x": -halfWidthIn, "y": -halfHeightIn,
		"width": widthIn, "height": heightIn,
		"rx": "0.125", "fill": "gray",
		"stroke": "black", "stroke-width": "0.01",
	}, true);
	// TODO: Corner holes, etc
	xmlEmitter.closeElement("g");
	xmlEmitter.closeElement("svg");
	xmlEmitter.endFile();
}

interface TextWriter {
	write(text:string):Promise<unknown>;
}

async function openTextWriter(file:string) : Promise<TextWriter & Deno.Closer> {
	await fsutil.mkParentDirs(file);
	const writer = await Deno.open(file, {create:true, write: true});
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

function panelSvgBuildRule(panelSize:PanelSize) : BuildRule {
	return {
		async invoke(ctx:BuildContext) {
			const textWriter = await openTextWriter(ctx.targetName);
			try {
				let writePromise:Promise<unknown> = Promise.resolve();
				generatePanelSvg(panelSize, (text:string) => {
					writePromise = writePromise.then(() => textWriter.write(text));
				});
				await writePromise;
			} finally {
				textWriter.close();
			}
		}
	}
}

//// Duplicate some command-running stuff

function prettyCmdArg(arg:string) : string {
	if( /^[A-Za-z0-9_\+\-\.]+$/.exec(arg) ) {
		return arg;
	} else {
		return `"${arg.replaceAll('\\','\\\\').replaceAll('"','\"')}"`;
	}
}

function prettyCmd(cmd:string[]) : string {
	return cmd.map(prettyCmdArg).join(' ');
}

async function doCmd(cmd:string[], ctx:BuildContext) : Promise<void> {
	ctx.logger.log(`Running \`${prettyCmd(cmd)}\`...`);
	let status : Deno.ProcessStatus;
	try {
		const proc = await Deno.run({cmd});
		status = await proc.status();
	} catch( e ) {
		const message = e.message || ""+e;
		throw new Error(`Failed to run command: \`${prettyCmd(cmd)}\`: ${message}`);
	}
	if( status.code != 0 ) {
		throw new Error(`\`${prettyCmd(cmd)}\` exited with status ${status.code}`);
	}
	ctx.logger.log(`\`${prettyCmd(cmd)}\` exited with status 0`)
	return Promise.resolve();
}

function panelPngBuldRule(name:string) : BuildRule {
	const inputSvgFile = `src/gen/svg/${name}.svg`;
	const outputFile = `GUI2D/${name}.png`;
	return {
		prereqs: [inputSvgFile],
		cmd: [GM_EXE,"convert","-background","none",inputSvgFile,outputFile],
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

const buildMutex = new Mutex();
buildMutex.logger = new PrefixLogger("P0020 build mutex:", console);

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

const builder = new Builder({
	logger: new PrefixLogger("P0020 builder:", console),
	rules: {
		"src/gen/svg/front.svg": panelSvgBuildRule(REASON_RACK_DIMS.FRONT),
		"GUI2D/front.png": panelPngBuldRule("front"),
		"info.lua": {
			targetType: "file",
		},
		"motherboard_def.lua": {
			targetType: "file",
		},
		"GUI2D": {
			targetType: "directory",
			prereqs: ["GUI2D/front.png"],
		},
		"GUI/Output": {
			isDirectory: true,
			prereqs: ["GUI2D"],
			invoke(ctx:BuildContext) : Promise<void> {
				return buildMutex.synchronized( () => {
					return doCmd([RE2DRENDER_EXE, "GUI2D", "GUI"], ctx);
				}, ctx.targetName);
			}
		},
		[LOCAL45_PATH]: {
			prereqs: join(["GUI/Output", "info.lua", "motherboard_def.lua"], rackPluginPrereqs),
			isDirectory: true,
			invoke(ctx:BuildContext) : Promise<void> {
				return buildMutex.synchronized( () => {
					return doCmd([PYTHON_EXE, BUILD45_PY, "local45", "Testing"], ctx);
				}, ctx.targetName);
			}
		},
		[UNIVERSAL45_PATH]: {
			prereqs: join(["GUI2D", "info.lua", "motherboard_def.lua"], rackPluginPrereqs),
			invoke(ctx:BuildContext) : Promise<void> {
				return buildMutex.synchronized( () => {
					return doCmd([PYTHON_EXE, BUILD45_PY, "universal45"], ctx);
				}, ctx.targetName);
			}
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
