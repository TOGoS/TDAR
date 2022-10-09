import { Action, ActionRunner } from './tdarx/types.ts';
import { FSAction } from 'SGP0019PACKAGES/fsaction@0.1/actions.ts';
import FSActionRunner from 'SGP0019PACKAGES/fsaction@0.1/Runner.ts';
import {
	filePathToUri,
	literalValueExpression,
	uriToExpression,
	uriToFilePath,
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
import LazyPromise from './LazyPromise.ts';

const BLACK_CIRCLE_SVG =
	'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="64" height="64">\n'+
	'\t<circle style="fill: black" cx="32" cy="32" r="24"/>\n'+
	'</svg>\n';

export interface PrintHelp {
   classRef: "http://ns.nuke24.net/SGUtils/Action/PrintHelp"
}
export interface CopyAction {
	classRef: "http://ns.nuke24.net/SGUtils/Action/Copy",
	sourceRef: string,
	destRef: string,
}
export interface IdentificationAction {
	classRef: "http://ns.nuke24.net/SGUtils/Action/Identify",
	sourceRefs: string[],
}
export interface NoAction {
	classRef: "http://ns.nuke24.net/SGUtils/Action/None",
}
export interface RunWebServer {
	classRef?: "http://ns.nuke24.net/SGUtils/Action/RunWebServer",
	serviceName?: string,
	port: number
}
export type SGUAction = PrintHelp|IdentificationAction|CopyAction|NoAction|RunWebServer; // TODO: Or FSActions, or whatever.

const URIREGEX = /^[a-z][a-z0-9\+\.\-]+:/;

/**
 * If arg appears to be a URI, return it.
 * Otherwise assume that it is a file path, and return the URI form of that.
 */
export function figureUri(arg:string) : URI {
	if( URIREGEX.exec(arg) ) return arg;
	return filePathToUri(arg.replaceAll('\\','/'));
}

class ActiveToolUsageError extends Error {
	constructor(message:string) {
		super(message);
		this.name = "ActiveToolUsageError";
	}
}

export function parseCommand(args:string[]) : Promise<SGUAction> {
	let commandName : string | undefined = undefined;
	const opts : {
		port?: number,
	} = {};
	const inputArguments : string[] = [];
	let slurpInputs = false;
	let m;
	for( let i=0; i<args.length; ++i ) {
		const arg = args[i];
		if( slurpInputs || !arg.startsWith("-") ) {
			if( commandName == undefined ) commandName = arg;
			else inputArguments.push(arg);
		} else if( (m = /^--port=(\d+)/.exec(arg)) != null ) {
			opts.port = +m[1]
		} else if( arg == "--" ) {
			slurpInputs = true;
		} else if( arg == "--help" ) {
			commandName = "help";
			break;
		} else {
			return Promise.reject(new ActiveToolUsageError(`Unrecognized argument: '${arg}'`));
		}
	}

	if( commandName == undefined ) {
		return Promise.reject(new ActiveToolUsageError(
			`Error: tdccu: No subcommand specified\n` +
			`  Try \`tdccu --help\` for help\n`
		));
	}
	switch( commandName ) {
	case "copy":
		if( inputArguments.length != 2 ) {
			throw new ActiveToolUsageError(`Copy takes exactly 2 arguments but was given ${JSON.stringify(inputArguments)}`);
		}
		return Promise.resolve({
			classRef: "http://ns.nuke24.net/SGUtils/Action/Copy",
			sourceRef: figureUri(args[1]),
			destRef: args[2]
		});
	case "help":
		return Promise.resolve({
			classRef: "http://ns.nuke24.net/SGUtils/Action/PrintHelp",
		});
	case "id":
		return Promise.resolve({
			classRef: "http://ns.nuke24.net/SGUtils/Action/Identify",
			sourceRefs: inputArguments,
		});
	case 'run-web-server':
		return Promise.resolve({
			classRef: "http://ns.nuke24.net/SGUtils/Action/RunWebServer",
			port: opts.port ?? 80
		});
	default:
		return Promise.reject(new ActiveToolUsageError(
			`Error: tdccu: Unrecognized sub-command '${commandName}'\n`
		));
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

import BlobLike1, { toReadableStream, ALLOW_BUFFER_REUSE, from as blobLikeFrom } from 'SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts';

export function runWebServer(opts:RunWebServer, ctx:ActiveContext) : Promise<void> {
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

import FileBlobLike from 'SGP0019PACKAGES/tdccu@0.1/FileBlobLike.ts';

function getBlob(uri:URI, ctx:ActiveContext) : Promise<BlobLike1> {
	const filePath = uriToFilePath(uri);
	if( filePath ) {
		return Promise.resolve(new FileBlobLike(filePath));
	}
	return fetch(uri).then(
		res => res.blob().then(blob => blobLikeFrom(blob)),
		_ => ctx.resolver.getBlob(uri) // Only use resolver last, since it stores stuff!
	);
}

const helpText = `
Activetool, 2022-05-06 edition.
Usage: activetool [command] [options...]

Commands:
  copy <source URI> <dest path>   Copy a URI-referenced resource to a file
  help                            Show this text
  id <input paths/URIs...>        Identify named inputs
  run-web-server                  Run a web server

Web server options:
  --port=<port>                   TCP port on which to listen

Notes:
  'id' output is of the form:
    <input, as given> + space + <hash URN>
`;

async function doSargAction(act:SGUAction, ctx:ActiveContext) : Promise<void> {
	switch( act.classRef ) {
	case "http://ns.nuke24.net/SGUtils/Action/PrintHelp":
		console.log(helpText);
		return Promise.resolve();
	case "http://ns.nuke24.net/SGUtils/Action/None":
		return Promise.resolve();
	case "http://ns.nuke24.net/SGUtils/Action/Copy":
		return ctx.resolver.checkOutFile(act.sourceRef, act.destRef);
	case "http://ns.nuke24.net/SGUtils/Action/RunWebServer":
		return runWebServer(act, ctx);
	case "http://ns.nuke24.net/SGUtils/Action/Identify":
		{
			const algo = BITPRINT_ALGORITHM;
			const idFormat = (path:string, urn:string) => (path + " " + urn); // TODO: Should be configurable
			for( const sourceRef of act.sourceRefs ) {
				const blob = await getBlob(figureUri(sourceRef), ctx);
				const hasher = algo.createHasher();
				for await(const chunk of blob.getChunkIterable(ALLOW_BUFFER_REUSE) ) {
					hasher.update(chunk);
				}
				const digest = hasher.digest();
				console.log(idFormat(sourceRef, BITPRINT_ALGORITHM.getUrn(new Uint8Array(digest))));
			}
		}
		return Promise.resolve();
	default:
		return Promise.reject(new Error((act as SGUAction).classRef + " action not implemented"));
	}
}

import { BASIC_FUNCTIONS } from 'SGP0019PACKAGES/tdar@0.1/basicfunctions.ts';
import { EnvLike } from './tdarx/types.ts';
import { makeTdarModuleFromEnvironment } from './tdarx/mod.ts';

import { makeRasterizationExpression } from './tdarx/batik.ts';
import { BuildContext } from 'https://deno.land/x/tdbuilder@0.5.10/Builder.ts';
import Logger from 'https://deno.land/x/tdbuilder@0.5.10/Logger.ts';

/** Mirrors resolver constructor parameters, but more optional */
interface DemoResolverOptions {
	datastorePromise? : Promise<Datastore1>;
	functionResultCache?: FunctionResultCacheInit;
	actionRunner?: ActionRunner;
	logger?: Logger;
}

function makeActionRunner(_env:EnvLike) {
	const fsActionRunner = new FSActionRunner();
	return (act:Action) => fsActionRunner.handle(act as FSAction);
}

function _createDatastoreFromEnv(env:EnvLike) : Promise<Datastore1> {
	const problems : string[] = [];
	const repoDir = env.get("CCOUCH_REPO_DIR");
	const storeSector = env.get("CCOUCH_STORE_SECTOR");
	if( repoDir == undefined ) {
		problems.push("CCOUCH_REPO_DIR not defined");
	}
	if( storeSector == undefined ) {
		problems.push("CCOUCH_STORE_SECTOR not defined");
	}
	if( repoDir != undefined && storeSector != undefined ) {
		return Promise.resolve(new FSDatastore({
			repoDir: repoDir,
			sector: storeSector,
			repoName: env.get("CCOUCH_REPO_NAME"),
			hashAlgorithm: BITPRINT_ALGORITHM,
		}));
	} else {
		const datastorePromise = Promise.reject(new Error(`Can't create datastore: ${problems.join(', ')}`));
		datastorePromise.catch(_ => {}); // Don't crash the whole process
		return datastorePromise;
	}
}

export function createDatastoreFromEnv(env:EnvLike) : Promise<Datastore1> {
	return new LazyPromise((resolve) => { resolve(_createDatastoreFromEnv(env)) });
}

async function _createDemoResolverFromEnv(env:EnvLike, opts:DemoResolverOptions={}) : Promise<AnActiveResolver> {
	const modOpts = {
		actionRunner: opts.actionRunner ?? makeActionRunner(env)
	}

	const datastorePromise = opts.datastorePromise ?? _createDatastoreFromEnv(env);

	let frc = opts.functionResultCache;
	if( frc == undefined ) {
		try {
			frc = localStorage;
		} catch( e ) {
			if( e.name != 'ReferenceError' ) throw e;
			
			(opts.logger ?? console).warn("No localStorage because --location not passed to Deno!  Function results will not persist!");
			frc = new Map<string,string>();
		}
	}
		
	const resolver = new AnActiveResolver({
		datastorePromise,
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
	
	resolver.loadModule(await makeTdarModuleFromEnvironment(env, modOpts));
	
	return resolver;
}

export function createDemoResolverFromEnv(env:EnvLike, opts:DemoResolverOptions={}) : LazyPromise<AnActiveResolver> {
	return new LazyPromise((resolve) => { resolve(_createDemoResolverFromEnv(env, opts)) });
}

export const buildRules = {
	"run-web-server": {
		async invoke(ctx:BuildContext) : Promise<void> {
			const resolver = await createDemoResolverFromEnv(Deno.env, { logger: ctx.logger });
			return runWebServer({port: 9191}, resolver.makeContext());
		}
	}
};

if( import.meta.main ) {
	const resolver = await createDemoResolverFromEnv(Deno.env);
	try {
		const action = await parseCommand(Deno.args);
		await doSargAction(action, resolver.makeContext());
	} catch( e ) {
		if( e.name == "ActiveToolUsageError" ) {
			console.error("activetool: Error: " + e.message);
			Deno.exit(1);
		} else {
			throw e;
		}
	}
}
