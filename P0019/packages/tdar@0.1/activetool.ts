// deno-lint-ignore-file no-explicit-any

import {
	ActiveContext, AnActiveResolver, ActiveFunctionImplementation,
	Expression, NamedSimplifiedValueExpression,
	filePathToExpression,
	filePathToUri,
	CONCAT_AFUNC, CONCAT_FUNCREF,
	URI,
	literalValueExpression,
	uriToExpression
} from './activeresolver.ts';

import { runCmdAndRequireSuccess } from "SGP0019PACKAGES/sgutils@0.1/cmdutil.ts";

function requireEnv(name:string) : string {
	const v = Deno.env.get(name);
	if( v ) return v;
	throw new Error(`${name} (environment variable) not set`);
}

interface ArgSpec<T, ReturnAs extends "item"|"list"> {
	arity?: "1"|"?"|"+"|"*",
	returnAs?: "item"|"list",
	transformer: (v:any) => T
}

const BATIK_RASTERIZE_FUNCREF = "http://ns.nuke24.net/SynthGen2100/Functions/RasterizeUsingBatik";
const BATIK_RASTERIZE_AFUNC : ActiveFunctionImplementation = async (args:NamedSimplifiedValueExpression[], ctx:ActiveContext) : Promise<Expression> => {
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

	const JAVA_EXE = Deno.env.get("JAVA_EXE") ?? "java";
	const BATIK_RASTERIZER_JAR = requireEnv("BATIK_RASTERIZER_JAR");

	const tempDir = await Deno.makeTempDir({prefix: "rasterize"});
	const inFile = `${tempDir}/xxxinput.svg`; // Name shouldn't matter?
	const checkoutPromises = [];
	checkoutPromises.push(ctx.resolver.checkOutFile(input, inFile));
	for( const fn in siblingFiles ) {
		checkoutPromises.push(ctx.resolver.checkOutFile(siblingFiles[fn], `${tempDir}/${fn}`));
	}
	await Promise.all(checkoutPromises);
	const outFile = await ctx.resolver.makeTempFile();

	await runCmdAndRequireSuccess({
		cmd: [JAVA_EXE,"-jar",BATIK_RASTERIZER_JAR,inFile,"-w",""+outWidth,"-h",""+outHeight,"-d",outFile],
		cwd: tempDir,
	}, ctx);

	return filePathToExpression(outFile);
}

const BLACK_CIRCLE_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="64" height="64">\n'+
	'\t<circle style="fill: black" cx="32" cy="32" r="24"/>\n'+
	'</svg>\n';

function rasterizationExpression(svgExpression:Expression|URI, width:number, height:number) : Expression {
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
				name: "width",
				valueExpression: literalValueExpression(height),
			},
		]
	}
}
/*
const uri = "active:http://ns.nuke24.net/SynthGen2100/Functions/RasterizeUsingBatik"+
"+input@"+encodeURIComponent("data:,"+encodeURI(someSvg))+
"+width@data:,128"+
"+height@data:,96";
console.log("SVG rasterization URI", uri);
*/

// deno-lint-ignore no-namespace
namespace SARG {
	export interface CopyAction {
		classRef: "SARG:Copy",
		sourceRef: string,
		destRef: string,
	}
	export interface NoAction {
		classRef: "SARG:NoOp",
	}
	export type Action = CopyAction|NoAction;

	const URIREGEX = /^[a-z][a-z0-9\+\.\-]+:/;

	/**
	 * If arg appears to be a URI, return it.
	 * Otherwise assume that it is a file path, and return the URI form of that.
	 */
	export function figureUri(arg:string) : URI {
		if( URIREGEX.exec(arg) ) return arg;
		return "file:"+filePathToUri(arg.replaceAll('\\','/'));
	}

	export function parseCommand(args:string[]) : SARG.Action {
		if( args.length == 0 ) return {
			classRef: "SARG:NoOp",
		};
	
		if( args[0] == "copy" ) {
			if( args.length != 3 ) {
				throw new Error(`Copy takes exactly 2 arguments but was given ${JSON.stringify(args.slice(1))}`);
			}
			return {
				classRef: "SARG:Copy",
				sourceRef: figureUri(args[1]),
				destRef: args[2]
			}
		}
	
		throw new Error(`Unrecognized action: '${args[0]}'`);
	}
}

function doSargAction(act:SARG.Action, ctx:ActiveContext) : Promise<void> {
	switch( act.classRef ) {
	case "SARG:NoOp":
		return Promise.resolve();
	case "SARG:Copy":
		return ctx.resolver.checkOutFile(act.sourceRef, act.destRef);
	default:
		return Promise.reject(new Error((act as SARG.Action).classRef + " action not implemented"));
	}
}

if( import.meta.main ) {
	const resolver = new AnActiveResolver;
	resolver.logger = console;
	resolver.defineAlias("builtin:circle.svg", literalValueExpression(BLACK_CIRCLE_SVG));
	resolver.prependFunctionImplementation(CONCAT_FUNCREF, CONCAT_AFUNC);
	resolver.prependFunctionImplementation(BATIK_RASTERIZE_FUNCREF, BATIK_RASTERIZE_AFUNC);
	const action = SARG.parseCommand(Deno.args);
	doSargAction(action, resolver.makeContext());
}

/*

So uh, to generate SVGs, I suppose I need a way to
check out a bunch of files to a directory, specified as the result of various expressions
run some process using that directory
collect the output of the process somehow

*/
