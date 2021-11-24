import Builder, {BuildRule, BuildContext} from 'https://deno.land/x/tdbuilder@0.3.0/Builder.ts';
import * as fsutil from 'https://deno.land/x/tdbuilder@0.3.0/FSUtil.ts';
import Unit, {UnitTable} from '../../P0019/src/sgutils/deno/tddims/Unit.ts';
import {INCH, distanceUnits} from '../../P0019/src/sgutils/deno/tddims/units.ts';
import ComplexAmount, {decodeComplexAmount} from '../../P0019/src/sgutils/deno/tddims/ComplexAmount.ts';
import PrettyXMLEmitter from '../../P0019/src/sgutils/deno/prettyxmlemitter.ts';

const GM_EXE = Deno.env.get("GM_EXE") || "gm.cmd";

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

function panelPngBuldRule(name:string) : BuildRule {
	const inputSvgFile = `src/gen/svg/${name}.svg`;
	const outputFile = `GUI2D/${name}.png`;
	return {
		prereqs: [inputSvgFile],
		cmd: [GM_EXE,"convert","-background","none",inputSvgFile,outputFile]
	}
}

const builder = new Builder({
	rules: {
		"src/gen/svg/front.svg": panelSvgBuildRule(REASON_RACK_DIMS.FRONT),
		"GUI2D/front.png": panelPngBuldRule("front")
	},
	globalPrerequisiteNames: ["make.ts"],
	defaultTargetNames: ["GUI2D/front.png"]
});

Deno.exit(await builder.processCommandLine(Deno.args));
