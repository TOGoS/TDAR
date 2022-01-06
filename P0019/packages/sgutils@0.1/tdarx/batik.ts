import BatikCommand from './BatikCommand.ts';
import {
	FSAction
} from 'SGP0019PACKAGES/fsaction@0.1/actions.ts';
import {
	ActiveContext, ActiveFunctionImplementation,
	NamedSimplifiedValueExpression,
} from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';
import {
	URI, Expression,
	filePathToExpression, uriToExpression,
	literalValueExpression,
} from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

export const BATIK_RASTERIZE_FUNCREF = "http://ns.nuke24.net/SynthGen2100/Functions/RasterizeUsingBatik";

export function makeRasterizationFunction(
	batikCommand:BatikCommand,
	fsActionRunner:(act:FSAction) => Promise<void>,
) : ActiveFunctionImplementation {
	return async (args:NamedSimplifiedValueExpression[], ctx:ActiveContext) : Promise<Expression> => {
		let outWidth : number|undefined;
		let outHeight : number|undefined;
		let input : Expression|undefined;
		let m : RegExpExecArray|null;
		const siblingFiles : {[fn:string]: Expression} = {};
		for( const arg of args ) {
			if( arg.name == "width" ) outWidth = +await ctx.resolver.getString(arg.valueExpression);
			else if( arg.name == "height" ) outHeight = +await ctx.resolver.getString(arg.valueExpression);
			else if( arg.name == "input" ) input = arg.valueExpression;
			else if( (m = /^files\/(.*)$/.exec(arg.name)) !== null ) {
				siblingFiles[m[1]] = arg.valueExpression;
			} else {
				throw new Error(`Unrecognized argument: ${arg.name}`);
			}
		}

		if( input === undefined ) throw new Error('`input` parameter required, but was not specified');
		if( outWidth === undefined ) throw new Error('`width` parameter required, but was not specified');
		if( outHeight === undefined ) throw new Error('`height` parameter required, but was not specified');

		//const JAVA_EXE = Deno.env.get("JAVA_EXE") ?? "java";
		//const BATIK_RASTERIZER_JAR = requireEnv("BATIK_RASTERIZER_JAR");

		const tempDir = await Deno.makeTempDir({ prefix: "rasterize" });
		const inFile = `${tempDir}/xxxinput.svg`; // Name shouldn't matter?
		const checkoutPromises = [];
		checkoutPromises.push(ctx.resolver.checkOutFile(input, inFile));
		for( const fn in siblingFiles ) {
			checkoutPromises.push(ctx.resolver.checkOutFile(siblingFiles[fn], `${tempDir}/${fn}`));
		}
		await Promise.all(checkoutPromises);
		const outFile = await ctx.resolver.makeTempFile();

		const action : FSAction = batikCommand.getConversionAction(inFile, outFile, {
			width: outWidth,
			height: outHeight,
		});
		await fsActionRunner(action);

		return filePathToExpression(outFile);
	}
}

export function makeRasterizationExpression(svgExpression:Expression|URI, width:number, height:number) : Expression {
	if( typeof(svgExpression) == 'string' ) svgExpression = uriToExpression(svgExpression)
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
		functionRef: "http://ns.nuke24.net/SynthGen2100/Functions/RasterizeUsingBatik",
		argumentExpressions: [
			{
				classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
				name: "input",
				valueExpression: svgExpression,
			},
			{
				classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
				name: "width",
				valueExpression: literalValueExpression(width),
			},
			{
				classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
				name: "height",
				valueExpression: literalValueExpression(height),
			},
		]
	}
}