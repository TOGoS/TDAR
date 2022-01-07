import {
	filePathToUri,
	literalValueExpression,
	uriToExpression,
	URI,
} from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

import {
	FSDatastore
} from 'SGP0019PACKAGES/tdccu@0.1/fsrepo.ts';
import {
	BITPRINT_ALGORITHM
} from 'SGP0019PACKAGES/tdccu@0.1/hash.ts';

import {
	ActiveContext, AnActiveResolver,
} from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';

const BLACK_CIRCLE_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="64" height="64">\n'+
	'\t<circle style="fill: black" cx="32" cy="32" r="24"/>\n'+
	'</svg>\n';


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

import { BASIC_FUNCTIONS } from 'SGP0019PACKAGES/tdar@0.1/basicfunctions.ts';
import { getFunctionsFromEnvironment, EnvLike } from './tdarx/functions.ts';

import { makeRasterizationExpression } from './tdarx/batik.ts';

export async function createDemoResolverFromEnv(env:EnvLike) : Promise<AnActiveResolver> {
	const repoDir = env.get("ccouch_repo_dir");
	const storeSector = env.get("ccouch_store_sector");
	const problems : string[] = [];
	if( repoDir == undefined ) {
		problems.push("ccouch_repo_dir not defined");
	}
	if( storeSector == undefined ) {
		problems.push("ccouch_store_sector not defined");
	}
	if( problems.length > 0 ) {
		throw new Error(`Can't create resolver: ${problems.join(', ')}`);
	}
	const resolver = new AnActiveResolver({
		datastore: new FSDatastore({
			repoDir: repoDir!,
			sector: storeSector!,
			repoName: env.get("ccouch_repo_name"),
			hashAlgorithm: BITPRINT_ALGORITHM,
		})
	});
	resolver.logger = console;

	resolver.defineAlias("builtin:circle.svg", literalValueExpression(BLACK_CIRCLE_SVG));
	resolver.defineAlias("builtin:rasterized-circle",
		makeRasterizationExpression(
			uriToExpression("builtin:circle.svg"),
			128, 128
		)
	);
	resolver.prependFunctions(BASIC_FUNCTIONS);
	resolver.prependFunctions(await getFunctionsFromEnvironment(env));

	return resolver;
}

if( import.meta.main ) {
	const resolver = await createDemoResolverFromEnv(Deno.env);
	const action = SARG.parseCommand(Deno.args);
	doSargAction(action, resolver.makeContext());
}

/*

So uh, to generate SVGs, I suppose I need a way to
check out a bunch of files to a directory, specified as the result of various expressions
run some process using that directory
collect the output of the process somehow

*/
