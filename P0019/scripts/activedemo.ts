// deno-lint-ignore-file no-explicit-any

import { mkParentDirs } from "https://deno.land/x/tdbuilder@0.5.8/FSUtil.ts";
import Logger, { NULL_LOGGER } from "https://deno.land/x/tdbuilder@0.5.8/Logger.ts";

type URI = string;
type FilePath = string;

const DIRNAME_BASENAME_REGEX = /^(.*?)\/([^\/]+)$/;

function splitPath(path:FilePath) {
	if( path.endsWith('/') ) throw new Error("Ambiguous '/'-suffixed path passed to splitPath");
	const m = DIRNAME_BASENAME_REGEX.exec(path);
	if( m ) {
		return {dirname:m[1], basename:m[2]};
	} else {
		return {dirname:".", basename:path};
	}
}

async function linkOrAtomicishCopy(source:FilePath, dest:FilePath) : Promise<void> {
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

/** Also used as URI reference!  variableName is simply a URI in that case. */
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

function uriToFilePath(uri:URI) : FilePath|undefined {
	return uri.startsWith("file:") ? decodeURIComponent(uri.substring(5)) : undefined;
}
function expressionToFilePath(v:Expression) : FilePath|undefined {
	if( v.classRef == "http://ns.nuke24.net/TOGVM/Expression/Variable" ) {
		return uriToFilePath(v.variableName);
		
	} else {
		return undefined;
	}
}
function isFileExpression(expr:Expression) : expr is FileExpression {
	return expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/Variable" && expr.variableName.startsWith("file:");
}
function filePathToUri(path:FilePath) : string {
	return "file:" + encodeURIComponent(path).replaceAll('%2F','/');
}
function filePathToExpression(path:FilePath) : Expression {
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/Variable",
		variableName: filePathToUri(path),
	}
}

// deno-lint-ignore no-empty-interface
interface ResolveOpts {
	// Any info that users should pass to the resolver
	// should go in here
}

// deno-lint-ignore no-empty-interface
interface CheckoutOptions {
}

interface ActiveResolver {
	resolve(expr:string|Expression, opts?:ResolveOpts) : Promise<SimplifiedExpression>;
	getString(expr:SimplifiedExpression) : Promise<string>;
	getBlob(expr:SimplifiedExpression) : Promise<Blob>;
	getFile(expr:SimplifiedExpression) : Promise<FilePath>;
	/**
	 * Put the result of the given expression at the specified location
	 * Files may be hardlinks into a repository so should not be changed!
	 * Checked out files should always be read-only.
	 */
	checkOutFile(expr:string|Expression, dest:FilePath, opts?:CheckoutOptions) : Promise<void>;
	makeTempFile() : Promise<FilePath>;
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

interface FileExpression extends Variable {
	variableName: `file:${string}`
}
interface HashURIExpression extends Variable {
	variableName: `urn:sha1:${string}`
}

/** Either a literal string value or a variable with a hash URI */
type SimplifiedExpression = HashURIExpression|LiteralStringExpression | FileExpression /* TODO: not file expressions! */;

interface NamedSimplifiedValueExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
	name: string,
	valueExpression: SimplifiedExpression,
}

type ActiveFunctionImplementation = (args:NamedSimplifiedValueExpression[], ctx:ActiveContext) => Promise<Expression>;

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

	protected canonicalizeArgumentList<X extends NamedValueExpression>(argumentExpressions:X[]) : X[] {
		return argumentExpressions.sort( (e1,e2) => {
			return e1.name < e2.name ? -1 : e1.name > e2.name ? +1 : 0;
		});
	}

	protected canonicalize(expr:SimplifiedExpression) : Promise<SimplifiedExpression> {
		return Promise.resolve(expr);
		// TODO: hash everything!
	}

	protected async applyFunction(functionRef:string, argumentExpressions:NamedSimplifiedValueExpression[]) : Promise<Expression> {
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

	/** Evaluates any functions and resolves URIs other than  */
	protected async eval(expression:Expression) : Promise<SimplifiedExpression> {
		switch( expression.classRef ) {
		case "http://ns.nuke24.net/TOGVM/Expression/LiteralString":
			return expression;
		case "http://ns.nuke24.net/TOGVM/Expression/Variable":
			{
				if( isFileExpression(expression) ) {
					// TODO: Store it in the repo
					this.logger.warn("Treating a file expression as simplified: "+expression.variableName);
					return expression;
				}
			}
			return Promise.reject(new Error(`Don't know how to resolve '${expression.variableName}'`));
		case "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication":
			{
				const canonicalizedArguments1 : NamedSimplifiedValueExpression[] = await Promise.all(expression.argumentExpressions.map( async ae => {
					const argumentValue = await this.eval(ae.valueExpression)
					const canonicalizedValueExpression = await this.canonicalize(argumentValue);
					return {
						classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
						name: ae.name,
						valueExpression: canonicalizedValueExpression
					} as NamedSimplifiedValueExpression;
				}));
				const canonicalizedArguments2 = this.canonicalizeArgumentList(canonicalizedArguments1);
				// At this point we could stringify the expression and use it to look up a cached result
				return this.eval(await this.applyFunction(expression.functionRef, canonicalizedArguments2));
			}
		}
	}

	protected tempFiles : {[path:FilePath]: FilePath} = {};

	public async makeTempFile() : Promise<FilePath> {
		const path = await Deno.makeTempFile();
		this.tempFiles[path] = path;
		return path;
	}
	protected recycleIfTempFile(path:FilePath) {
		if( this.tempFiles[path] ) {
			Deno.remove(path).catch( _err => {
				this.logger.warn(`Failed to remove temp file ${path}`);
			})
			delete this.tempFiles[path];
		}
	}

	public getString(expr:SimplifiedExpression) : Promise<string> {
		if( expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/LiteralString" ) {
			return Promise.resolve(expr.literalValue);
		}
		throw new Error(`Don't know how to get string from expression: ${JSON.stringify(expr)}`);
	}

	public async getBlob(expr:SimplifiedExpression) : Promise<Blob> {
		if( expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/LiteralString" ) {
			return new Blob([new TextEncoder().encode(expr.literalValue).buffer]);
		}
		let filePath : FilePath|undefined;
		if( (filePath = expressionToFilePath(expr)) !== undefined ) {
			return new Blob([await Deno.readFile(filePath)]);
		}
		throw new Error(`Don't know how to get blob from expression: ${JSON.stringify(expr)}`);
	}

	public async getFile(expr:SimplifiedExpression) : Promise<FilePath> {
		let filePath : FilePath|undefined;
		if( (filePath = expressionToFilePath(expr)) !== undefined ) {
			return filePath;
		}

		const blob = await this.getBlob(expr);
		filePath = await this.makeTempFile();
		const writer = await Deno.open(filePath, {write: true, create: true});
		try {
			const reader = blob.stream().getReader();
			let readResult : ReadableStreamReadResult<Uint8Array>;
			while( (readResult = await reader.read()) ) {
				if( readResult.value ) await writer.write(readResult.value);
				if( readResult.done ) break;
			}
		} finally {
			writer.close();
		}
		return filePath;
	}

	public resolve(expr:string|Expression, _opts:ResolveOpts={}) : Promise<SimplifiedExpression> {
		if( typeof(expr) == "string" ) expr = parseUri(expr);
		//this.logger.log("Resolving", expr);
		return this.eval(expr);
	}
	
	public async checkOutFile(expr:URI|Expression, dest:FilePath, _opts:CheckoutOptions={}) : Promise<void> {
		const resultPath = await this.getFile(await this.resolve(expr));
		if( resultPath == dest ) return Promise.resolve();

		await linkOrAtomicishCopy(resultPath, dest);
		this.recycleIfTempFile(resultPath);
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
	assertEquals(await resolver.getString(await resolver.resolve("data:,Hello,%20world!")), "Hello, world!");
});

const CONCAT_FUNCREF = "http://ns.nuke24.net/TOGVM/Functions/Concatenate";
const CONCAT_AFUNC = async (args:NamedValueExpression[], ctx:ActiveContext) : Promise<any> => {
	const results : string[] = [];
	for( const a of args ) {
		if( a.name == "item" ) {
			results.push(await ctx.resolver.getString(await ctx.resolver.resolve(a.valueExpression)));
		} else {
			throw new Error(`Non-'item' argument given to concat: ${a.name}`);
		}
	}
	return results.join("");
};

Deno.test("resolve concat string", async () => {
	const resolver = new AnActiveResolver();
	resolver.prependFunctionImplementation(CONCAT_FUNCREF, CONCAT_AFUNC);
	assertEquals(await resolver.getString(await resolver.resolve("active:http://ns.nuke24.net/TOGVM/Functions/Concatenate+item@data:,Hello,%20+item@data:,world!")), "Hello, world!");
});

import { runCmdAndRequireSuccess } from "../src/sgutils/deno/cmdutil.ts";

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
	console.log("SVG rasterization URI", uri);
	assertEquals(await resolver.resolve(
		uri, // squish it!
	) instanceof Blob, true);
});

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
