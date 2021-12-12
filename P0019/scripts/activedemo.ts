// deno-lint-ignore-file no-explicit-any

import { mkParentDirs } from "https://deno.land/x/tdbuilder@0.5.8/FSUtil.ts";
import Logger, { NULL_LOGGER } from "https://deno.land/x/tdbuilder@0.5.8/Logger.ts";

const DIRNAME_BASENAME_REGEX = /^(.*?)\/([^\/]+)$/;

function splitPath(path:string) {
	if( path.endsWith('/') ) throw new Error("Ambiguous '/'-suffixed path passed to splitPath");
	const m = DIRNAME_BASENAME_REGEX.exec(path);
	if( m ) {
		return {dirname:m[1], basename:m[2]};
	} else {
		return {dirname:".", basename:path};
	}
}

async function linkOrAtomicishCopy(source:string, dest:string) : Promise<void> {
	if( source == dest ) return;
	await mkParentDirs(dest);
	try {
		await Deno.link(source, dest);
	} catch( e ) {
		const {dirname: destDirname, basename: destBasename} = splitPath(dest);
		const tempName = `${destDirname}/.${destBasename}.temp${new Date().getTime()}`;
		await Deno.copyFile(source, tempName);
		await Deno.rename(tempName, dest);
	}
}

////

interface Variable {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/Variable",
	variableName: string,
}

interface NamedValueExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
	name: string,
	valueExpression: Expression,
}

interface LiteralStringExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
	literalValue: string,
}

// Active URIs actually encode TOGVM expressions!
interface FunctionApplication {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
	functionRef: string,
	// TOGVM-Spec allows any expression, but for simplicity let's
	// assume they're all named
	argumentExpressions: NamedValueExpression[]
}

type Expression = Variable|FunctionApplication|LiteralStringExpression;

const activeUriRegex = /^active:([^\+]+)(?:\+(.*))?$/;
const activeArgRegex = /^([^\+@]+)@([^\+]*)$/;
const dataUriRegex = /^data:([^,]*),(.*)$/;

function parseUri(uri:string) : Expression {
	let m : RegExpExecArray|null;
	if( (m = activeUriRegex.exec(uri)) !== null) {
		const functionRef = decodeURIComponent(m[1]);
		const argumentExpressions : NamedValueExpression[] = [];
		if( m[2] !== undefined ) for( const argKv of m[2].split(/\+/) ) {
			if( (m = activeArgRegex.exec(argKv)) ) {
				argumentExpressions.push({
					classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
					name: decodeURIComponent(m[1]),
					valueExpression: parseUri(decodeURIComponent(m[2]))
				});
			} else {
				throw new Error(`Badly formeed argument in active URI: '${argKv}' (full URI: '${uri}')`);
			}
		}
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
			functionRef,
			argumentExpressions
		}
	} else if( (m = dataUriRegex.exec(uri)) !== null ) {
		if( /;base64/.exec(m[1]) ) {
			throw new Error("base64 data URIs not yet supported");
		}
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
			literalValue: decodeURIComponent(m[2]),
		}
	} else {
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/Variable",
			variableName: uri
		}
	}
}

interface FileRef {
	classRef: "xx:FileRef",
	path: string,
	// If a function returns a temporary file,
	// it may be deleted at will by the caller
	isTemporary?: boolean
}

function isFileRef(v:any) : v is FileRef {
	return v.classRef == "xx:FileRef";
}

interface URIRef {
	classRef: "xx:URIRef",
	uri: string
}

function isUriRef(v:any) : v is FileRef {
	return v.classRef == "xx:URIRef";
}


// deno-lint-ignore no-empty-interface
interface ResolveOpts {
	// Any info that users should pass to the resolver
	// should go in here
}

type ActiveReturnableTypeName = "Any"|"Blob"|"String"|"File"|"Resource";

type ActiveReturnableType<Name> =
	Name extends "Any" ? any :
	Name extends "Blob" ? Blob :
	Name extends "String" ? string :
	Name extends "File" ? FileRef :
	Name extends "Resource" ? URIRef :
	never;

// deno-lint-ignore no-empty-interface
interface CheckoutOptions {
}

interface ActiveResolver {
	resolve<TypeName extends ActiveReturnableTypeName>(expr:string|Expression, ctx:ResolveOpts, returnType:TypeName) : Promise<ActiveReturnableType<TypeName>>;
	/**
	 * Put the result of the given expression at the specified location
	 * Files may be hardlinks into a repository so should not be changed!
	 * Checked out files should always be read-only.
	 */
	checkOutFile(expr:string|Expression, dest:string, opts?:CheckoutOptions) : Promise<void>;
	makeTempFile() : Promise<FileRef>;
}

interface ActiveContext extends ResolveOpts {
	resolver : ActiveResolver,
	logger : Logger,
}

const EMPTY_LIST : readonly never[] = Object.freeze([]);

/**
 * An error type that should be thrown by an ActiveFunctionImplementation
 * when it cannot handle the arguments, but another implemnentation may be able to.
 */
class UnhandleableByThisImplementation extends Error {
	public get callerShouldTryAnotherImplementation() : boolean { return true; }
	constructor(message?:string) {
		super(message);
	}
}

function errorIndicatesAnotherImplementationShouldBeTried(e:Error) : boolean {
	return (e as any).callerShouldTryAnotherImplementation === true;
}

type ActiveFunctionImplementation = (args:NamedValueExpression[], ctx:ActiveContext) => Promise<any>;

class AnActiveResolver implements ActiveResolver {
	public logger : Logger = NULL_LOGGER;
	/**
	 * List of implementations for each function name.
	 * Most specific should go first, as those will be tried first.
	 */
	protected functionImplementations : {[functionRef:string]: ActiveFunctionImplementation[]} = {};

	public prependFunctionImplementation(functionRef:string, impl:ActiveFunctionImplementation) : void {
		if( this.functionImplementations[functionRef] === undefined ) {
			this.functionImplementations[functionRef] = [];
		}
		this.functionImplementations[functionRef].unshift(impl);
	}

	protected canonicalizeArgumentList(argumentExpressions:NamedValueExpression[]) : NamedValueExpression[] {
		return argumentExpressions.sort( (e1,e2) => {
			return e1.name < e2.name ? -1 : e1.name > e2.name ? +1 : 0;
		});
	}

	protected valueToCanonicalExpression(value:any) : Promise<Expression> {
		if( typeof(value) === 'string' ) {
			return Promise.resolve({
				classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
				literalValue: value,
			});
		} else {
			return Promise.reject(new Error("Canonicalization of "+typeof(value)+" not yet implemented"));
		}
	}

	protected async applyFunction(functionRef:string, argumentExpressions:NamedValueExpression[]) : Promise<any> {
		const possibleImplementations = this.functionImplementations[functionRef] ?? EMPTY_LIST;
		const messages : string[] = [];
		for( const impl of possibleImplementations ) {
			try {
				return await impl(argumentExpressions, this.makeContext());
			} catch( e ) {
				if( errorIndicatesAnotherImplementationShouldBeTried(e) ) {
					messages.push(e.message);
					continue;
				} else {
					throw e;
				}
			}
		}
		const message = possibleImplementations.length == 0 ?
			`Unknown function ${functionRef}` :
			`No implementation of ${functionRef} was suitable` +
			(messages.length > 0 ? ": " + messages.map(m => `- ${m}`).join('\n') : "");

		return Promise.reject(new UnhandleableByThisImplementation(message));
	}

	protected async eval(expression:Expression) : Promise<any> {
		switch( expression.classRef ) {
		case "http://ns.nuke24.net/TOGVM/Expression/LiteralString":
			return Promise.resolve(expression.literalValue);
		case "http://ns.nuke24.net/TOGVM/Expression/Variable":
			return Promise.reject(new Error(`Don't know how to resolve '${expression.variableName}'`));
		case "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication":
			{
				const canonicalizedArguments1 : NamedValueExpression[] = await Promise.all(expression.argumentExpressions.map( async ae => {
					const argumentValue = await this.eval(ae.valueExpression)
					const canonicalizedValueExpression = await this.valueToCanonicalExpression(argumentValue);
					return {
						classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
						name: ae.name,
						valueExpression: canonicalizedValueExpression
					} as NamedValueExpression;
				}));
				const canonicalizedArguments2 = this.canonicalizeArgumentList(canonicalizedArguments1);
				// At this point we could stringify the expression and use it to look up a cached result
				return this.applyFunction(expression.functionRef, canonicalizedArguments2);
			}
		}
	}

	protected tempFilesCreated : string[] = [];

	public async makeTempFile() : Promise<FileRef> {
		const path = await Deno.makeTempFile();
		this.tempFilesCreated.push(path);
		return {
			classRef: "xx:FileRef",
			path,
			isTemporary: true,
		};
	}
	protected recycleTempFile(path:string) {
		Deno.remove(path).catch( _err => {
			this.logger.warn(`Failed to remove temp file ${path}`);
		});
	}

	protected async convert<TypeName extends ActiveReturnableTypeName>(value:any, desiredType:TypeName) : Promise<ActiveReturnableType<TypeName>> {
		switch( desiredType ) {
		case "Any":
			return Promise.resolve(value);
		case "String":
			if( typeof(value) == "string" ) {
				return value as ActiveReturnableType<TypeName>;
			}
			break;
		case "Blob":
			if( typeof(value) == 'string' ) {
				value = new TextEncoder().encode(value);
			}
			if( value instanceof Uint8Array ) {
				value = new Blob([value.buffer]);
			}
			if( isFileRef(value) ) {
				return new Blob([await Deno.readFile(value.path)]) as ActiveReturnableType<TypeName>;
			}
			break;
		case "File":
			if( isFileRef(value) ) {
				return value as ActiveReturnableType<TypeName>;
			}
			if( typeof(value) == 'string' ) {
				value = new TextEncoder().encode(value);
			}
			if( value instanceof Uint8Array ) {
				value = new Blob([value.buffer]);
			}
			if( value instanceof Blob ) {
				const file = await this.makeTempFile();
				const writer = await Deno.open(file.path, {write: true, create: true});
				try {
					const reader = value.stream().getReader();
					let readResult : ReadableStreamReadResult<Uint8Array>;
					while( (readResult = await reader.read()) ) {
						if( readResult.value ) await writer.write(readResult.value);
						if( readResult.done ) break;
					}
				} finally {
					writer.close();
				}
				return file as ActiveReturnableType<TypeName>;
			}
		}
		throw new Error("convert not yet implemented");
	}

	public resolve<TypeName extends ActiveReturnableTypeName>(expr:string|Expression, _opts:ResolveOpts, desiredType:ActiveReturnableTypeName) : Promise<ActiveReturnableType<TypeName>> {
		if( typeof(expr) == "string" ) expr = parseUri(expr);
		//this.logger.log("Resolving", expr);
		return this.eval(expr).then( v => {
			//this.logger.log("Resolved", expr, " -> ", v);
			return this.convert(v, desiredType)
		});
	}
	
	public async checkOutFile(expr:string|Expression, dest:string, _opts:CheckoutOptions={}) : Promise<void> {
		const result : FileRef = await this.resolve(expr, {}, "File");
		if( result.path == dest ) return Promise.resolve();

		await linkOrAtomicishCopy(result.path, dest);
		if( result.isTemporary ) {
			await Deno.remove(result.path);
		}
		return Promise.resolve();
	}

	public makeContext(opts:ResolveOpts={}) : ActiveContext {
		return {
			resolver: this,
			logger: this.logger,
			...opts
		}
	}
}


//// Tests

import { assertEquals } from "https://deno.land/std@0.117.0/testing/asserts.ts";

Deno.test("parse active URI with no arguments", () => {
	assertEquals({
		classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
		functionRef: "http://example.com/Function/Foo",
		argumentExpressions: []
	} as Expression, parseUri("active:http://example.com/Function/Foo"));
});

Deno.test("parse active URI with one argument", () => {
	assertEquals({
		classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
		functionRef: "http://example.com/Function/Foo",
		argumentExpressions: [
			{
				classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
				name: "xyz",
				valueExpression: {
					classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
					literalValue: "Hello, world!"
				}
			}
		]
	} as Expression, parseUri("active:http://example.com/Function/Foo+xyz@data:,Hello,%20world!"));
});

Deno.test("resolve trivial string", async () => {
	const resolver = new AnActiveResolver();
	assertEquals(await resolver.resolve("data:,Hello,%20world!", {}, "String"), "Hello, world!");
});

const CONCAT_FUNCREF = "http://ns.nuke24.net/TOGVM/Functions/Concatenate";
const CONCAT_AFUNC = async (args:NamedValueExpression[], ctx:ActiveContext) : Promise<any> => {
	const results : string[] = [];
	for( const a of args ) {
		if( a.name == "item" ) {
			results.push(await ctx.resolver.resolve(a.valueExpression, {}, "String"));
		} else {
			throw new Error(`Non-'item' argument given to concat: ${a.name}`);
		}
	}
	return results.join("");
};

Deno.test("resolve concat string", async () => {
	const resolver = new AnActiveResolver();
	resolver.prependFunctionImplementation(CONCAT_FUNCREF, CONCAT_AFUNC);
	assertEquals(await resolver.resolve("active:http://ns.nuke24.net/TOGVM/Functions/Concatenate+item@data:,Hello,%20+item@data:,world!", {}, "String"), "Hello, world!");
});

import { runCmdAndRequireSuccess } from "../src/sgutils/deno/cmdutils.ts";

function requireEnv(name:string) : string {
	const v = Deno.env.get(name);
	if( v ) return v;
	throw new Error(`${name} (environment variable) not set`);
}

const BATIK_RASTERIZE_FUNCREF = "http://ns.nuke24.net/SynthGen2100/Functions/RasterizeUsingBatik";
const BATIK_RASTERIZE_AFUNC : ActiveFunctionImplementation = async (args:NamedValueExpression[], ctx:ActiveContext) : Promise<FileRef> => {
	let outWidth : number|undefined;
	let outHeight : number|undefined;
	let input : Expression|undefined;
	let m : RegExpExecArray|null;
	const siblingFiles : {[fn:string]: Expression} = {};
	for( const arg of args ) {
		if( arg.name == "width" ) outWidth = +await ctx.resolver.resolve(arg.valueExpression, ctx, "String");
		else if( arg.name == "height" ) outHeight = +await ctx.resolver.resolve(arg.valueExpression, ctx, "String");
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
		cmd: [JAVA_EXE,"-jar",BATIK_RASTERIZER_JAR,inFile,"-w",""+outWidth,"-h",""+outHeight,"-d",outFile.path],
		cwd: tempDir,
	},
	ctx.logger.log.bind(ctx.logger)
	);

	return outFile;
}

/*
Deno.test("rasterize", async () => {
	const resolver = new AnActiveResolver();
	resolver.prependFunctionImplementation(CONCAT_FUNCREF, CONCAT_AFUNC);
	resolver.prependFunctionImplementation(BATIK_RASTERIZE_FUNCREF, BATIK_RASTERIZE_AFUNC);
	const someSvg =
		'<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="64" height="64">\n'+
		'\t<circle style="fill: black" cx="32" cy="32" r="24"/>\n'+
		'</svg>\n';

	const uri = "active:http://ns.nuke24.net/SynthGen2100/Functions/RasterizeUsingBatik"+
		"+input@"+encodeURIComponent("data:,"+encodeURI(someSvg))+
		"+width@data:,128"+
		"+height@data:,96";
	console.log("SVG rasterozatopm IRO", uri);
	assertEquals(await resolver.resolve(
		uri, // squish it!
		{}, "Blob"
	) instanceof Blob, true);
});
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
				sourceRef: args[1],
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
