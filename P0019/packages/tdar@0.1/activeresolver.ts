// deno-lint-ignore-file no-explicit-any
import { mkParentDirs } from "https://deno.land/x/tdbuilder@0.5.10/FSUtil.ts";
import Logger, { NULL_LOGGER } from "https://deno.land/x/tdbuilder@0.5.10/Logger.ts";

export type URI = string;
export type FilePath = string;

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
	} catch( _e ) {
		const {dirname: destDirname, basename: destBasename} = splitPath(dest);
		const tempName = `${destDirname}/.${destBasename}.temp${new Date().getTime()}`;
		await Deno.copyFile(source, tempName);
		await Deno.rename(tempName, dest);
	}
}

//// TOGVM[-like] expression classes

/** Also used as URI reference!  variableName is simply a URI in that case. */
export interface Variable {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/Variable",
	variableName: string,
}

export interface NamedValueExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
	name: string,
	valueExpression: Expression,
}

export interface LiteralStringExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
	literalValue: string,
}

// Active URIs actually encode TOGVM expressions!
export interface FunctionApplication {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
	functionRef: string,
	// TOGVM-Spec allows any expression, but for simplicity let's
	// assume they're all named
	argumentExpressions: NamedValueExpression[]
}

export type Expression = Variable|FunctionApplication|LiteralStringExpression;

const activeUriRegex = /^active:([^\+]+)(?:\+(.*))?$/;
const activeArgRegex = /^([^\+@]+)@([^\+]*)$/;
const dataUriRegex = /^data:([^,]*),(.*)$/;

export function uriToExpression(uri:string) : Expression {
	let m : RegExpExecArray|null;
	if( (m = activeUriRegex.exec(uri)) !== null) {
		const functionRef = decodeURIComponent(m[1]);
		const argumentExpressions : NamedValueExpression[] = [];
		if( m[2] !== undefined ) for( const argKv of m[2].split(/\+/) ) {
			if( (m = activeArgRegex.exec(argKv)) ) {
				argumentExpressions.push({
					classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
					name: decodeURIComponent(m[1]),
					valueExpression: uriToExpression(decodeURIComponent(m[2]))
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
export function filePathToUri(path:FilePath) : string {
	return "file:" + encodeURIComponent(path).replaceAll('%2F','/');
}
export function filePathToExpression(path:FilePath) : Expression {
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/Variable",
		variableName: filePathToUri(path),
	}
}

export function literalValueExpression(v:any) : Expression {
	if( typeof(v) == 'string' ) {
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
			literalValue: v
		}
	} else {
		throw new Error(`${typeof(v)} values not yet supported by literalValueExpression`);
	}
}

// deno-lint-ignore no-empty-interface
interface ResolveOpts {
	// Any info that users should pass to the resolver
	// should go in here
}

// deno-lint-ignore no-empty-interface
export interface CheckoutOptions {
}

export interface ActiveResolver {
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

export interface ActiveContext extends ResolveOpts {
	resolver : ActiveResolver,
	logger : Logger,
}

const EMPTY_LIST : readonly never[] = Object.freeze([]);

/**
 * An error type that should be thrown by an ActiveFunctionImplementation
 * when it cannot handle the arguments, but another implemnentation may be able to.
 */
export class UnhandleableByThisImplementation extends Error {
	public get callerShouldTryAnotherImplementation() : boolean { return true; }
	constructor(message?:string) {
		super(message);
	}
}

function errorIndicatesAnotherImplementationShouldBeTried(e:Error) : boolean {
	return (e as any).callerShouldTryAnotherImplementation === true;
}

export interface FileExpression extends Variable {
	variableName: `file:${string}`
}
export interface SHA1URNExpression extends Variable {
	variableName: `urn:sha1:${string}`
}

/** Either a literal string value or a variable with a hash URI */
type SimplifiedExpression = SHA1URNExpression|LiteralStringExpression | FileExpression /* TODO: not file expressions! */;

export interface NamedSimplifiedValueExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
	name: string,
	valueExpression: SimplifiedExpression,
}

export type ActiveFunctionImplementation = (args:NamedSimplifiedValueExpression[], ctx:ActiveContext) => Promise<Expression>;

export class AnActiveResolver implements ActiveResolver {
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

	protected aliases : {[name:string]: Expression} = {};

	public defineAlias(name:string, expression:Expression) {
		this.aliases[name] = expression;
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
	protected async eval(expression:Expression, usedAliases:string[]=[]) : Promise<SimplifiedExpression> {
		switch( expression.classRef ) {
		case "http://ns.nuke24.net/TOGVM/Expression/LiteralString":
			return expression;
		case "http://ns.nuke24.net/TOGVM/Expression/Variable":
			{
				if( this.aliases[expression.variableName] ) {
					for( const alias of usedAliases ) {
						if( alias == expression.variableName ) {
							throw new Error(`Self-referrential alias: `+usedAliases.join(' = '));
						}
					}
					usedAliases.push(expression.variableName);
					return this.eval(this.aliases[expression.variableName], usedAliases);
				}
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
		return Promise.reject(new Error(`Don't know how to resolve expression: ${JSON.stringify(expression)}`));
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
		if( typeof(expr) == "string" ) expr = uriToExpression(expr);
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

export const CONCAT_FUNCREF = "http://ns.nuke24.net/TOGVM/Functions/Concatenate";
export const CONCAT_AFUNC : ActiveFunctionImplementation = async (args:NamedValueExpression[], ctx:ActiveContext) => {
	const results : string[] = [];
	for( const a of args ) {
		if( a.name == "item" ) {
			results.push(await ctx.resolver.getString(await ctx.resolver.resolve(a.valueExpression)));
		} else {
			throw new Error(`Non-'item' argument given to concat: ${a.name}`);
		}
	}
	return literalValueExpression(results.join(""));
};
