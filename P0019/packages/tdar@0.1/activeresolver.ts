// deno-lint-ignore-file no-explicit-any
import {
	Expression,
	FunctionApplication,
	NamedValueExpression,
	SHA1URNExpression,
	LiteralNumberExpression,
	LiteralStringExpression,
	SubjectExpression,

	expressionToFilePath,
	expressionToUri,
	uriToExpression,
	isFileExpression,
	isSha1Urn,
	isSha1UrnExpression,
} from './expressions.ts';
import { mkParentDirs } from "https://deno.land/x/tdbuilder@0.5.10/FSUtil.ts";
import Logger, { NULL_LOGGER } from "https://deno.land/x/tdbuilder@0.5.10/Logger.ts";
import { URI, FilePath } from "SGP0019PACKAGES/tdtypes@0.1/synx.ts";
import BlobLike1, { ALLOW_BUFFER_REUSE, from as blobLikeFrom } from "SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts";
import FileBlobLike from 'SGP0019PACKAGES/tdccu@0.1/FileBlobLike.ts';
import Datastore1 from "SGP0019PACKAGES/tdtypes@0.1/Datastore1.ts";
import { KeyValueStore, AsyncKeyValueStore, asyncKeyValueStoreFrom } from './kvstore.ts';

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

type Resolveable = URI|Expression;

export interface ActiveResolver {
	/**
	 * Figure out the 'hard parts' of resolving an expression
	 * without doing anything specific with it.
	 * The result may be passed to getString, getNumber, etc.
	 * 
	 * Resolve may cache external resources and calculated results.
	 * Going straight to getX might skip steps to avoid using the datastore.
	 */
	resolve(expr:Resolveable, opts?:ResolveOpts) : Promise<SimplifiedExpression>;
	getString(expr:Resolveable) : Promise<string>;
	getNumber(expr:Resolveable) : Promise<number>;
	getBlob(expr:Resolveable) : Promise<BlobLike1>;
	getFile(expr:Resolveable) : Promise<FilePath>;
	/**
	 * Put the result of the given expression at the specified location
	 * Files may be hardlinks into a repository so should not be changed!
	 * Checked out files should always be read-only.
	 */
	checkOutFile(expr:Resolveable, dest:FilePath, opts?:CheckoutOptions) : Promise<void>;
	makeTempFile() : Promise<FilePath>;
	/** Wait for any background tasks to finish */
	join() : Promise<void>;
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

import * as rat from 'SGP0019PACKAGES/tddims@0.1/RationalNumber.ts';

function parseNumber(numStr:number|string) : number {
	if( typeof(numStr) == 'number' ) return numStr;
	return rat.toNumber(rat.parse(numStr));
}

/** Either a literal value, a hash URI reference, or an RDFSubject thing */
export type SimplifiedExpression =
	LiteralNumberExpression|LiteralStringExpression|
	SHA1URNExpression|SubjectExpression<SHA1URNExpression>;

type NonCanonicalizedExpression = SimplifiedExpression & {
	isCanonical?: false
}
type Canonicalized = {
	isCanonical?: true
}
type CanonicalizedExpression = SHA1URNExpression | LiteralNumberExpression | SimplifiedExpression & {
	isCanonical?: true
}

interface NamedValueEx<Exp> {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
	name: string,
	valueExpression: Exp,
}

export type NamedSimplifiedValueExpression = NamedValueEx<SimplifiedExpression>;

export type ActiveFunctionImplementation = (args:NamedSimplifiedValueExpression[], ctx:ActiveContext) => Promise<Expression>;

export interface ActiveFunctionWithImplementation {
	functionRef: URI,
	implementation: ActiveFunctionImplementation,
}

export interface TDARModule {
	name?: string,
	functions?: ActiveFunctionWithImplementation[];
	functionAliases?: {[alias:string]: string};
	expressionAlises?: {[alias:string]: Expression};
}

export function mergeModules(modules:TDARModule[]) {
	const result = {
		functions: [] as ActiveFunctionWithImplementation[],
		functionAliases: {} as {[alias:string]: string},
		expressionAlises: {} as {[alias:string]: Expression},
	};
	for( const mod of modules ) {
		if( mod.functions ) for( const func of mod.functions ) {
			result.functions?.push(func);
		}
		if( mod.functionAliases ) for( const k in mod.functionAliases ) {
			result.functionAliases[k] = mod.functionAliases[k];
		}
		if( mod.expressionAlises ) for( const k in mod.expressionAlises ) {
			result.expressionAlises[k] = mod.expressionAlises[k];
		}
	}
	return result;
}

export type FunctionResultCacheInit = KeyValueStore<string,string>|AsyncKeyValueStore<string,string>|Storage;

export interface AnActiveResolverParameters {
	datastore? : Datastore1,
	datastorePromise? : Promise<Datastore1>;
	functionResultCache : FunctionResultCacheInit;
	logger? : Logger;
	functions? : ActiveFunctionWithImplementation[];
	modules? : TDARModule[];
}

type ResolutionEvent = {
	classRef: "anactiveresolver:Event/Calculating",
	inputRef: URI,
} | {
	classRef: "anactiveresolver:Event/CalculationError",
	inputRef: URI,
	error: Error,
} | {
	classRef: "anactiveresolver:Event/Calculated",
	inputRef: URI,
	output: Expression,
} | {
	classRef: "anactiveresolver:Event/CalculationResultMissing",
	inputRef: URI,
} | {
	classRef: "anactiveresolver:Event/ReadFromPersistentCache",
	inputRef: URI,
	outputRef: URI,
} | {
	classRef: "anactiveresolver:Event/ReadFromProcessCache",
	inputRef: URI,
	output: SimplifiedExpression,
};

/** A string is 'canonical enough' if its data URI form is <30 chars. */
const CANONICAL_ENOUGH_REGEX = /^(?:[A-Za-z0-9_+\.-]{3}|[\u00-\u7f]){0,10}$/;

function mergeRecords<V>(a:Record<string,V>, b:Record<string,V>) {
	const c : Record<string,V> = {};
	for( const i in a ) c[i] = a[i];
	for( const i in b ) c[i] = b[i];
	return c;
}

function findAliasLoops(aliases:Record<string,string>) : string[][] {
	const verifiedOkay = new Set<string>();
	const loops = new Map<string,string[]>();
	roots: for( const k in aliases ) {
		let alias = k;
		const chain = [];
		while( alias != undefined ) {
			if( verifiedOkay.has(k) ) continue roots;

			/*
			const loop = loops.get(alias);
			if( loop != undefined ) {
				chain.push(...loop);
				loops.set(k, chain);
				continue roots;
			}
			*/

			chain.push(alias);
			for( let i=0; i<chain.length-1; ++i ) {
				if( chain[i] == alias ) {
					loops.set(k, chain);
					//for( let j=i; j>=0; --j ) {
					//	loops.set(chain[j], chain.slice(j));
					//}
					continue roots;
				}
			}

			alias = aliases[alias];
		}
		for( const a of chain ) verifiedOkay.add(a);
	}
	return [...loops.values()];
}

function validateAliases(aliases:Record<string,string>, terminals:ReadonlySet<string>, what:string) {
	const loops = findAliasLoops(aliases);
	const errors = [];
	for( const loop of loops ) {
		errors.push(loop.join(' = ')+' (loop)');
	}
	for( const k in aliases ) {
		if( aliases[aliases[k]] == undefined && !terminals.has(aliases[k]) ) {
			errors.push(`${k} = ${aliases[k]} = undefined`);
		}
	}
	if( errors.length > 0 ) {
		throw new Error(`Failed to validate ${what}:\n${errors.map(e => `- ${e}`).join("\n")}`);
	}
	return aliases;
}

function union<X>( ...sets:ReadonlySet<X>[] ) : ReadonlySet<X> {
	if( sets.length == 0 ) return new Set<X>();
	if( sets.length == 1 ) return sets[0];
	const res = new Set<X>();
	for( const set of sets ) {
		for( const item of set ) {
			res.add(item);
		}
	}
	return res;
}

export class AnActiveResolver implements ActiveResolver {
	public logger : Logger = NULL_LOGGER;
	protected datastorePromise : Promise<Datastore1>;
	protected functionResultCache : AsyncKeyValueStore<string,string>;
	/**
	 * List of implementations for each function name.
	 * Most specific should go first, as those will be tried first.
	 */
	protected functionImplementations : {[functionRef:string]: ActiveFunctionImplementation[]} = {};
	// TODO: A persistent map of some sort, probably passed in the constructor
	protected functionApplicationCache : Map<string,Promise<CanonicalizedExpression>> = new Map();

	constructor(params:AnActiveResolverParameters) {
		this.datastorePromise =
			params.datastore ? Promise.resolve(params.datastore) :
			params.datastorePromise ? params.datastorePromise :
			Promise.reject("No datastore configured on resolver"); // TODO: Lazy rejection.  Also the resolver should have a name.
		if( params.logger != undefined ) this.logger = params.logger;
		if( params.functions != undefined ) this.prependFunctions(params.functions);
		this.functionResultCache = asyncKeyValueStoreFrom(params.functionResultCache);
		if( params.modules ) for( const mod of params.modules ) this.loadModule(mod);
	}

	protected logEvent(e:ResolutionEvent) {
		this.logger.log(e);
	}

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

	protected expressionAliases : {[name:string]: Expression} = {};
	protected functionAliases : {[name:string]: string} = {}; // Might eventually allow lambdas or someth

	/** @deprecated - use loadModule */
	public defineAlias(name:string, expression:Expression) {
		this.expressionAliases[name] = expression;
	}

	public loadModule(mod:TDARModule) : void {
		const newFunctionAliases = mod.functionAliases ?
			validateAliases(
				mergeRecords(this.functionAliases, mod.functionAliases),
				union(
					new Set<string>(Object.keys(this.functionImplementations)),
					new Set((mod.functions ?? []).map(i => i.functionRef)),
				),
				`function aliases after loading ${mod.name ? `module '${mod.name}'` : 'module'}`
			) :
			this.functionAliases;

		if( mod.functions ) this.prependFunctions(mod.functions);
		if( mod.expressionAlises ) for( const k in mod.expressionAlises ) this.expressionAliases[k] = mod.expressionAlises[k];
		this.functionAliases = newFunctionAliases;
	}

	////

	protected store(blob:BlobLike1) : Promise<SHA1URNExpression> {
		return this.datastorePromise.then(ds => ds.store(blob)).then( uri => {
			if( !isSha1Urn(uri) ) {
				throw new Error("datastore#store returned non-SHA1 URI: "+uri);
			}
			return uriToExpression(uri);
		});
	}

	protected canonicalizeArgumentList<X extends NamedValueExpression>(argumentExpressions:X[]) : X[]&Canonicalized {
		return argumentExpressions.sort( (e1,e2) => {
			return e1.name < e2.name ? -1 : e1.name > e2.name ? +1 : 0;
		}) as X[]&Canonicalized;
	}

	protected async canonicalize(expr:SimplifiedExpression) : Promise<CanonicalizedExpression> {
		const value = await Promise.resolve(expr);
		if(
			value.classRef == "http://ns.nuke24.net/TOGVM/Expression/LiteralNumber" ||
			isSha1UrnExpression(value)
		)
		return value;
		
		if( value.classRef == "http://ns.nuke24.net/TOGVM/Expression/LiteralString" ) {
			if( typeof(value.literalValue) == 'string' && CANONICAL_ENOUGH_REGEX.exec(value.literalValue) != null ) {
				return value as CanonicalizedExpression;
			}
			return this.store(blobLikeFrom(value.literalValue));
		}
		
		throw new Error(`Crap I don't know how to canonicalize ${JSON.stringify(value)}`);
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

	protected async eval(expression:Expression, usedAliases:string[]=[]) : Promise<NonCanonicalizedExpression> {
		const result = await this._eval(expression, usedAliases);
		//console.log("Eval", expression, " -> ", result);
		return result;
	}

	public async join() : Promise<void> {
		for( const [k,p] of this.functionApplicationCache ) {
			this.logger.log(`Waiting for ${k} to settle...`);
			const result = await p.then( _ => "ok", _ => "error" );
			this.logger.log(`${k} -> ${result}`);
		}
	}

	/**
	 * Given a URI of a cached calculation result,
	 * validate that the referenced object can be found in our datastore.
	 * If so, the reference is returned, and if not, undefined is returned,
	 * and maybe you should just run the calculation again to regenerate the data.
	*/
	protected validateCached(uri:URI|undefined, inputRef:URI) : Promise<URI|undefined> {
		// TODO: If uri is a RDF subject (or similar), recurse.
		return uri != undefined && isSha1Urn(uri) ?
			this.datastorePromise.then(ds => ds.fetch(uri)).then( _ => uri, _ => {
				this.logEvent({
					classRef: "anactiveresolver:Event/CalculationResultMissing",
					inputRef
				})
				return undefined;
			}) :
			Promise.resolve(undefined);
	}

	protected resolveFunctionRef(functionRef:string) : string {
		const usedAliases : string[] = [];
		let resolved;
		while( (resolved = this.functionAliases[functionRef]) != null ) {
			usedAliases.push(functionRef);
			functionRef = resolved;
			if( usedAliases.includes(functionRef) ) {
				usedAliases.push(functionRef);
				throw new Error(`Oh no, there's a function alias loop: `+usedAliases.join(' = '));
			}
		}
		return functionRef;
	}

	/** Evaluates any functions and resolves URIs other than hash ones */
	protected async _eval(expression:Expression, usedAliases:string[]=[]) : Promise<SimplifiedExpression> {
		switch( expression.classRef ) {
		case "http://ns.nuke24.net/TOGVM/Expression/LiteralString":
			return expression;
		case "http://ns.nuke24.net/TOGVM/Expression/LiteralNumber":
			return expression;
		case "http://ns.nuke24.net/TOGVM/Expression/Variable":
			{
				if( this.expressionAliases[expression.variableName] ) {
					for( const alias of usedAliases ) {
						if( alias == expression.variableName ) {
							throw new Error(`Self-referrential expression alias: `+usedAliases.join(' = '));
						}
					}
					usedAliases.push(expression.variableName);
					return this.eval(this.expressionAliases[expression.variableName], usedAliases);
				}
				if( isSha1UrnExpression(expression) ) {
					return expression;
				}
				if( isFileExpression(expression) ) {
					const fileBlob = new FileBlobLike(expressionToFilePath(expression)!);
					return this.store(fileBlob);
				}
				// "a sequence of characters beginning with a letter and followed by any combination of letters, digits, plus (+), period (.), or hyphen (-)"
				// -- https://en.wikipedia.org/wiki/Uniform_Resource_Identifier, on the 'scheme' component
				if( /^[a-zA-Z][a-zA-Z0-9\+\.\-]+:.*/.exec(expression.variableName) != null ) {
					// Then presumably a URI.  Could validate that the rest is well formed.
					// AnActiveResolver doesn't know what to with it, but we can try fetching it!
					return fetch(expression.variableName).then(res => res.blob()).then(blob => blobLikeFrom(blob)).then(blobLike => this.store(blobLike));
				}
				return Promise.reject(new Error(`Don't know how to resolve '${expression.variableName}'`));
			}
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
				const canonicalFunctionRef = this.resolveFunctionRef(expression.functionRef);
				const canonicalizedExpression : FunctionApplication = {
					classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
					functionRef: canonicalFunctionRef,
					argumentExpressions: canonicalizedArguments2,
				}

				const activeUri = await expressionToUri(canonicalizedExpression);
				// At this point we could stringify the expression and use it to look up a cached result
				let resultPromise : Promise<CanonicalizedExpression>|undefined = this.functionApplicationCache.get(activeUri);
				if( resultPromise == undefined ) {
					resultPromise = this.functionResultCache.getAsync(activeUri).then(uri => this.validateCached(uri, activeUri)).then( cachedResultUri => {
						if( cachedResultUri == undefined ) {
							return this.applyFunction(canonicalFunctionRef, canonicalizedArguments2).then(res =>
								this.eval(res)
							).then( simp => this.canonicalize(simp) ).then( canon => {
								const resultUri = expressionToUri(canon);
								this.functionResultCache.setAsync(activeUri, resultUri);
								this.logEvent({
									classRef: 'anactiveresolver:Event/Calculated',
									inputRef: activeUri,
									output: canon,
								});
								return canon;
							}).catch( (error:Error) => {
								this.logEvent({
									classRef: "anactiveresolver:Event/CalculationError",
									inputRef: activeUri,
									error,
								})
								return Promise.reject(error);
							});
						} else {
							this.logEvent({
								classRef: "anactiveresolver:Event/ReadFromPersistentCache",
								inputRef: activeUri,
								outputRef: cachedResultUri
							})
							return uriToExpression(cachedResultUri) as CanonicalizedExpression;
						}
					});
					this.functionApplicationCache.set(activeUri, resultPromise);
				} else {
					resultPromise = resultPromise.then( res => {
						this.logEvent({
							classRef: "anactiveresolver:Event/ReadFromProcessCache",
							inputRef: activeUri,
							output: res,
						});
						return res;
					});
				}
				return resultPromise;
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

	public async getNumber(expr:Resolveable) : Promise<number> {
		expr = await this.resolve(expr);
		if( expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/LiteralNumber" ) {
			return Promise.resolve(parseNumber(expr.literalValue));
		}
		return this.getString(expr).then( str => parseNumber(str) );
	}

	public async getString(expr:Resolveable) : Promise<string> {
		expr = await this.resolve(expr);
		if( expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/LiteralString" && typeof(expr.literalValue) == 'string' ) {
			return Promise.resolve(expr.literalValue);
		}
		return this.getBlob(expr).then( async (blob) => {
			const substrings : string[] = [];
			const td = new TextDecoder();
			for await( const part of blob.getChunkIterable(ALLOW_BUFFER_REUSE) ) {
				substrings.push(td.decode(part));
			}
			return substrings.join('');
		});
	}

	public async getBlob(expr:Resolveable) : Promise<BlobLike1> {
		const resolved = await this.resolve(expr);
		if( resolved.classRef == "http://ns.nuke24.net/TOGVM/Expression/LiteralString" ) {
			return Promise.resolve(blobLikeFrom(resolved.literalValue));
		} else if( isSha1UrnExpression(resolved) ) {
			return this.datastorePromise.then(ds => ds.fetch(resolved.variableName));
		} /* else if( isFileExpression(expr) ) {
			let filePath : FilePath|undefined;
			if( (filePath = expressionToFilePath(expr)) !== undefined ) {
				return Promise.resolve(new FileBlobLike(filePath));
			}	
		} */

		throw new Error(`Don't know how to get blob from expression: ${JSON.stringify(expr)}`);
	}

	public async getFile(expr:Resolveable) : Promise<FilePath> {
		expr = await this.resolve(expr);
		let filePath : FilePath|undefined;
		if( (filePath = expressionToFilePath(expr)) !== undefined ) {
			return filePath;
		}

		const blob = await this.getBlob(expr);
		if( blob.filePath ) return blob.filePath;

		filePath = await this.makeTempFile();
		const writer = await Deno.open(filePath, {write: true, create: true});
		try {
			for await( const chunk of blob.getChunkIterable() ) {
				writer.write(chunk);
			}
		} finally {
			writer.close();
		}
		return filePath;
	}

	public resolve(expr:Resolveable, _opts:ResolveOpts={}) : Promise<SimplifiedExpression> {
		if( typeof(expr) == "string" ) expr = uriToExpression(expr);
		//this.logger.log("Resolving", expr);
		return this.eval(expr);
	}
	
	public async checkOutFile(expr:Resolveable, dest:FilePath, _opts:CheckoutOptions={}) : Promise<void> {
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
