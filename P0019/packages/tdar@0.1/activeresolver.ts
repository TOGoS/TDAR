// deno-lint-ignore-file no-explicit-any
import {
	Expression,
	NamedValueExpression,
	SHA1URNExpression,
	LiteralStringExpression,
	expressionToFilePath,
	uriToExpression,
	isFileExpression,
	isSha1UrnExpression,
} from './expressions.ts';
import { mkParentDirs } from "https://deno.land/x/tdbuilder@0.5.10/FSUtil.ts";
import Logger, { NULL_LOGGER } from "https://deno.land/x/tdbuilder@0.5.10/Logger.ts";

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
	} catch( _e ) {
		const {dirname: destDirname, basename: destBasename} = splitPath(dest);
		const tempName = `${destDirname}/.${destBasename}.temp${new Date().getTime()}`;
		await Deno.copyFile(source, tempName);
		await Deno.rename(tempName, dest);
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
		this.name = "UnhandleableByThisImplementation";
	}
}

function errorIndicatesAnotherImplementationShouldBeTried(e:Error) : boolean {
	return (e as any).callerShouldTryAnotherImplementation === true;
}

/** Either a literal string value or a variable with a hash URI */
export type SimplifiedExpression = SHA1URNExpression|LiteralStringExpression;

export interface NamedSimplifiedValueExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
	name: string,
	valueExpression: SimplifiedExpression,
}

export type ActiveFunctionImplementation = (args:NamedSimplifiedValueExpression[], ctx:ActiveContext) => Promise<Expression>;

export interface ActiveFunctionWithImplementation {
	functionRef: URI,
	implementation: ActiveFunctionImplementation,
}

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

	/** Prepends the functions to the internal list in reverse order
	 * (i.e. last in the input list will be end up on the front of the
	 * implementations list) */
	public prependFunctions(functions:ActiveFunctionWithImplementation[]) {
		for( const af of functions ) {
			this.prependFunctionImplementation(af.functionRef, af.implementation);
		}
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
				if( isSha1UrnExpression(expression) ) {
					return expression;
				}
				if( isFileExpression(expression) ) {
					// need to store it!
					throw new Error(`Need to store ${expression.variableName} to complete evaluation of expression, but that logic is not yet implemented`);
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
