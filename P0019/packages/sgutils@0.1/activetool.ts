import {
	filePathToUri,
	literalValueExpression,
	uriToExpression,
	URI,
} from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';
import Datastore1 from "SGP0019PACKAGES/tdtypes@0.1/Datastore1.ts";
import {
	FSDatastore
} from 'SGP0019PACKAGES/tdccu@0.1/fsrepo.ts';
import {
	BITPRINT_ALGORITHM
} from 'SGP0019PACKAGES/tdccu@0.1/hash.ts';

import {
	ActiveContext, AnActiveResolver, FunctionResultCacheInit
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
	export interface RunWebServer {
		classRef?: "SARG:RunWebServer",
		serviceName?: string,
		port: number
	}
	export type Action = CopyAction|NoAction|RunWebServer;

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
		} else if( args[0] == 'run-web-server' ) {
			let port = 80;
			for( const arg of args.slice(1) ) {
				let m : RegExpExecArray|null;
				if( (m = /^--port=(\d+)/.exec(arg)) !== null ) {
					port = +m[1];
				} else {
					throw new Error(`Unrecognized argument to run-web-server: '${arg}'`);
				}
			}
			return {
				classRef: "SARG:RunWebServer",
				port,
			}
		}
	
		throw new Error(`Unrecognized action: '${args[0]}'`);
	}
}

import { Server as WebServer, ConnInfo } from 'https://deno.land/std@0.119.0/http/server.ts';

interface URIResParams {
	relativePathToUriRes : string;
	style : "raw"|"browse";
	urn : string;
	name? : string;
	subPath? : string;
}

function charCount(haystack:string, needle:string) : number {
	let count = 0;
	for( const c of haystack ) {
		if( c == needle ) ++count;
	}
	return count;
}

function parseUriResParams(url:URL) : URIResParams|null {
	if( url.pathname == "/uri-res/N2R" ) {
		return {
			relativePathToUriRes: "./",
			style: "raw",
			urn: url.search
		}
	}
	const m = /^\/uri-res\/(raw|browse)\/([^\/]+)(?:\/([^\/]+))?(\/.*)?$/.exec(url.pathname)
	if( m != null ) {
		return {
			relativePathToUriRes: "../".repeat(charCount(url.pathname, "/")-2),
			style: m[1] as "raw"|"browse",
			urn: m[2],
			name: m[3],
			subPath: m[4],
		}
	}
	return null;
}

import { toReadableStream } from 'SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts';

export function runWebServer(opts:SARG.RunWebServer, ctx:ActiveContext) : Promise<void> {
	const serv = new WebServer({
		handler: async (request:Request, _connInfo:ConnInfo) : Promise<Response> => {
			const url = new URL(request.url);
			if( url.pathname == '/' ) {
				return Promise.resolve(new Response("Welcome to ActiveTool web server.  Maybe try /uri-res/something"));
			}
			const uriResParams = parseUriResParams(url);
			if( uriResParams ) {
				try {
					const simplified = await ctx.resolver.resolve(uriResParams.urn);
					const blob = await ctx.resolver.getBlob(simplified);
					return new Response(
						toReadableStream(blob),
						{
							status: 200,
							statusText: "Found you a blob",
						}
					);
				} catch( err ) {
					return new Response(
						err.stack ?? ""+err,
						{
							status: 500,
							statusText: "Problems!",
							headers: {
								"content-type": "text/plain" // Or somethiung idk
							}	
						}
					);
				}
			}
			
			return Promise.resolve(new Response("Hello from '"+request.url+": "+JSON.stringify(uriResParams)));
		}
	});
	console.info(`Starting web server on port ${opts.port}...`);
	return serv.serve(Deno.listen({port: opts.port, transport: "tcp"}));
}

function doSargAction(act:SARG.Action, ctx:ActiveContext) : Promise<void> {
	switch( act.classRef ) {
	case "SARG:NoOp":
		return Promise.resolve();
	case "SARG:Copy":
		return ctx.resolver.checkOutFile(act.sourceRef, act.destRef);
	case "SARG:RunWebServer":
		return runWebServer(act, ctx);
	default:
		return Promise.reject(new Error((act as SARG.Action).classRef + " action not implemented"));
	}
}

import { BASIC_FUNCTIONS } from 'SGP0019PACKAGES/tdar@0.1/basicfunctions.ts';
import { getFunctionsFromEnvironment, EnvLike } from './tdarx/functions.ts';

import { makeRasterizationExpression } from './tdarx/batik.ts';
import { BuildContext } from 'https://deno.land/x/tdbuilder@0.5.10/Builder.ts';
import Logger from 'https://deno.land/x/tdbuilder@0.5.10/Logger.ts';

/** Mirrors resolver constructor parameters, but more optional */
interface DemoResolverOptions {
	datastore? : Datastore1;
	functionResultCache?: FunctionResultCacheInit;
	logger?: Logger;
}

export async function createDemoResolverFromEnv(env:EnvLike, opts:DemoResolverOptions={}) : Promise<AnActiveResolver> {
	const problems : string[] = [];

	let datastore = opts.datastore;
	if( datastore == undefined ) {
		const repoDir = env.get("ccouch_repo_dir");
		const storeSector = env.get("ccouch_store_sector");
		if( repoDir == undefined ) {
			problems.push("ccouch_repo_dir not defined");
		}
		if( storeSector == undefined ) {
			problems.push("ccouch_store_sector not defined");
		}
		if( repoDir != undefined && storeSector != undefined ) {
			datastore = new FSDatastore({
				repoDir: repoDir,
				sector: storeSector,
				repoName: env.get("ccouch_repo_name"),
				hashAlgorithm: BITPRINT_ALGORITHM,
			})
		}
	}

	let frc = opts.functionResultCache;
	if( frc == undefined ) {
		try {
			frc = localStorage;
		} catch( e ) {
			if( e.name != 'ReferenceError' ) throw e;
			
			console.warn("No localStorage because --location not passed to Deno!  Function results will not persist!");
			frc = new Map<string,string>();
		}
	}
	
	if( datastore == undefined || problems.length > 0 ) {
		throw new Error(`Can't create resolver: ${problems.join(', ')}`);
	}
	
	const resolver = new AnActiveResolver({
		datastore,
		functionResultCache: frc,
		logger: opts.logger,
	});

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

export const buildRules = {
	"run-web-server": {
		async invoke(ctx:BuildContext) : Promise<void> {
			const resolver = await createDemoResolverFromEnv(Deno.env, { logger: ctx.logger });
			return runWebServer({port: 9191}, resolver.makeContext());
		}
	}
};

/*

So uh, to generate SVGs, I suppose I need a way to
check out a bunch of files to a directory, specified as the result of various expressions
run some process using that directory
collect the output of the process somehow

*/
