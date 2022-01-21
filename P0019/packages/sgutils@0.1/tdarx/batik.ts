import { EnvLike, FilePath } from './types.ts';
import BatikCommand from './BatikCommand.ts';
import {
	FSAction
} from 'SGP0019PACKAGES/fsaction@0.1/actions.ts';
import {
	ActiveContext, ActiveFunctionImplementation,
	NamedSimplifiedValueExpression,
	TDARModule, mergeModules,
	UnhandleableByThisImplementation,
} from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';
import {
	URI, Expression,
	filePathToExpression, uriToExpression,
	literalValueExpression,
} from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

type FSActionHandler = (act:FSAction) => Promise<void>;

const JAVA_EXE_ENVKEY = "JAVA_EXE";
const BATIK_RASTERIZER_JAR_ENVKEY = "BATIK_RASTERIZER_JAR";

export const BATIK_RASTERIZE_FUNCREF = "http://ns.nuke24.net/SynthGen2100/Functions/RasterizeUsingBatik";

export function makeRasterizationFunction(
	batikCommand:BatikCommand,
	fsActionRunner:(act:FSAction) => Promise<void>,
) : ActiveFunctionImplementation {
	return async (args:NamedSimplifiedValueExpression[], ctx:ActiveContext) : Promise<Expression> => {
		let outWidth : number|undefined;
		let outHeight : number|undefined;
		let input : Expression|undefined;
		let inputFilename : string|undefined;
		let m : RegExpExecArray|null;
		const files : {[fn:string]: Expression} = {};
		for( const arg of args ) {
			if( arg.name == "width" ) outWidth = await ctx.resolver.getNumber(arg.valueExpression);
			else if( arg.name == "height" ) outHeight = await ctx.resolver.getNumber(arg.valueExpression);
			else if( arg.name == "input" ) input = arg.valueExpression;
			else if( arg.name == "input-filename" ) inputFilename = await ctx.resolver.getString(arg.valueExpression);
			else if( (m = /^files\/(.*)$/.exec(arg.name)) !== null ) {
				files[m[1]] = arg.valueExpression;
			} else {
				throw new Error(`Unrecognized argument: ${arg.name}`);
			}
		}
		
		if( inputFilename != undefined ) {
			if( files[inputFilename] == undefined ) {
				throw new Error(`'input-filename' = ${JSON.stringify(inputFilename)}, but no 'files/${inputFilename}' was specified`)
			}
		} else if( input != undefined ) {
			inputFilename = "xxxinput.svg";
			files[inputFilename] = input;
		} else {
			throw new Error('`input` parameter required, but was not specified');
		}
		if( outWidth === undefined ) throw new Error('`width` parameter required, but was not specified');
		if( outHeight === undefined ) throw new Error('`height` parameter required, but was not specified');
		
		//const JAVA_EXE = Deno.env.get("JAVA_EXE") ?? "java";
		//const BATIK_RASTERIZER_JAR = requireEnv("BATIK_RASTERIZER_JAR");
		
		const tempDir = await Deno.makeTempDir({ prefix: "rasterize" });
		const checkoutPromises = [];
		for( const fn in files ) {
			checkoutPromises.push(ctx.resolver.checkOutFile(files[fn], `${tempDir}/${fn}`));
		}
		await Promise.all(checkoutPromises);
		const outFile = await ctx.resolver.makeTempFile();
		
		const action : FSAction = batikCommand.getConversionAction(`${tempDir}/${inputFilename}`, outFile, {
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

function getBatikRasterizationImplementation(
	javaExePath:FilePath|undefined,
	batikRasterizerJarPath:FilePath|undefined,
	fsActionHandler:FSActionHandler
) : ActiveFunctionImplementation {
	const reasonsForNotBeingAvailable:string[] = [];

	if( javaExePath == undefined ) reasonsForNotBeingAvailable.push(`${JAVA_EXE_ENVKEY} not set`);
	if( batikRasterizerJarPath == undefined ) reasonsForNotBeingAvailable.push(`${BATIK_RASTERIZER_JAR_ENVKEY} not set`);

	if( javaExePath != undefined && batikRasterizerJarPath != undefined ) {
		const batikCommand = new BatikCommand({
			batikCmd: [javaExePath, "-jar", batikRasterizerJarPath]
		});
		return makeRasterizationFunction(
			batikCommand,
			fsActionHandler,
		);
	} else {
		return () => {
			return Promise.reject(
				new UnhandleableByThisImplementation(
					reasonsForNotBeingAvailable.join(", ")
				)
			);
		}
	}
}

export function makeTdarModuleFromEnvironment(env:EnvLike, opts:{actionRunner:(act:FSAction)=>Promise<void>}) : Promise<TDARModule> {
	const javaExePath = env.get(JAVA_EXE_ENVKEY);
	const batikRasterizerJarPath = env.get(BATIK_RASTERIZER_JAR_ENVKEY);

	return Promise.resolve({
		functions: [
			{
				functionRef: BATIK_RASTERIZE_FUNCREF,
				implementation: getBatikRasterizationImplementation(javaExePath, batikRasterizerJarPath, opts.actionRunner)
			}
		]
	});
}
