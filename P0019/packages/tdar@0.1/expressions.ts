// TODO: All expression types (and trivial functions) should be moved to their own library

import BlobLike1, { from as blobLikeFrom, isBlobLike1 } from 'SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts';

//// TOGVM[-like] expression classes

//// Some types copied from tdtypes:

const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");

export type URI           = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/URI"};
export type LiteralString = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/Literal"};
export type FilePath      = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/FilePath"};

/** Also used as URI reference!  variableName is simply a URI in that case. */
export interface VariableExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/Variable",
	variableName: string,
}

export interface NamedValueExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
	name: string,
	valueExpression: Expression,
}

export interface LiteralNumberExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralNumber",
	literalValue: number,
}
export interface LiteralStringExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
	literalValue: string|BlobLike1,
}

// Active URIs actually encode TOGVM expressions!
export interface FunctionApplication {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
	functionRef: string,
	// TOGVM-Spec allows any expression, but for simplicity let's
	// assume they're all named
	argumentExpressions: NamedValueExpression[]
}

/**
 * Represents a value that cannot be directly represented,]
 * but is encoded by another, 'source', value.
 * 
 * Note that 'x-rdf-subject:X' and '[x-]parse-rdf:X' URIs are equivalent to a subject expression
 * with encodingRef=http://ns.nuke24.net/TOGVM/Encodings/RDFXML and sourceExpression=X
 * 
 * TODO: Once the shape seems settled, document it in TOGVM-Spec
 */
export interface SubjectExpression<D extends Expression> {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/Subject";
	/**
	 * Expression that provides the thing which can be
	 * interpreted to determine the subject
	 */
	sourceExpression: D;
	/**
	 * How is the subject encoded in the source?
	 * e.g.
	 * http://ns.nuke24.net/TOGVM/Encodings/RDFXML - encodes anything
	 * http://ns.nuke24.net/TOGVM/Encodings/JSON - encodes a JavaScript object
	 * http://ns.nuke24.net/TOGVM/Encodings/TEFArchive - encodes a directory
	 */
	encodingRef: string;
	/**
	 * A name whose meaning depends on the source format, indicating which
	 * object from the source we are referring to.
	 * In an RDF document, this might be the node ID.
	 * May be empty string to mean the 'root' object in cases where that is unambiguous.
	 */
	fragmentId: string;
}

export type Expression = VariableExpression|FunctionApplication|LiteralNumberExpression|LiteralStringExpression|SubjectExpression<Expression>;

export type FileURI = `file:${string}`;

// What I'm going for here with SHA-1 URN is 'something that can be stored into the repository'.
// Every ActiveResolver must have a repository into which to store results!
// Conceivably we could allow other schemes, but I don't want to deal with the parameterization right now.
export type SHA1URN = `urn:sha1:${string}` | `urn:bitprint:${string}`;
const SHA1URN_REGEX = /^urn:(?:sha1|bitprint):([a-zA-Z2-7]{32})/;

export interface FileExpression extends VariableExpression {
	variableName: FileURI
}
export interface SHA1URNExpression extends VariableExpression {
	variableName: SHA1URN
}

//// Utilities for recognition and manipulation

const activeUriRegex = /^active:([^\+]+)(?:\+(.*))?$/;
const activeArgRegex = /^([^\+@]+)@([^\+]*)$/;
const dataUriRegex = /^data:([^,]*),(.*)$/;

export function uriToExpression(uri:SHA1URN) : SHA1URNExpression;
export function uriToExpression(uri:FileURI) : FileExpression;
export function uriToExpression(uri:string) : Expression;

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

export function uriToFilePath(uri:URI) : FilePath|undefined {
	if( !uri.startsWith("file:") ) return undefined;
	const filePath = decodeURIComponent(uri.substring(5));
	let m;
	if( (m = /^\/\/\/([A-Za-z]:.*)/.exec(filePath)) != null ) {
		// e.g. "file:///C:/blah blah blah" => "C:/blah blah blah";
		return m[1];
	} else if( (m = /^\/\/(\/.*)/.exec(filePath)) != null ) {
		// e.g. "file:///foo" -> "/foo";
		return m[1];
	} else {
		return filePath;
	}
}
export function expressionToFilePath(v:Expression) : FilePath|undefined {
	if( v.classRef == "http://ns.nuke24.net/TOGVM/Expression/Variable" ) {
		return uriToFilePath(v.variableName);
	} else {
		return undefined;
	}
}
export function isFileExpression(expr:Expression) : expr is FileExpression {
	return expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/Variable" && expr.variableName.startsWith("file:");
}
export function isSha1Urn(uri:string) : uri is SHA1URN {
	return SHA1URN_REGEX.exec(uri) != null;
}
export function isSha1UrnExpression(expr:Expression) : expr is SHA1URNExpression {
	return expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/Variable" &&
		isSha1Urn(expr.variableName);
}

export function filePathToUri(path:FilePath) : FileURI {
	path = path.replaceAll('\\','/');
	if( path.startsWith("//") ) {
		// Oooh a network path
	} else if( path.startsWith("/") ) {
		path = "//" + path;
	} else if( /^[A-Za-z]:\//.exec(path) ) {
		// Presumably a Windows path like "C:/something or other";
		path = "///" + path;
	}
	return `file:${encodeURIComponent(path).replaceAll('%3A',':').replaceAll('%2F','/')}`;
}
export function filePathToExpression(path:FilePath) : FileExpression {
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/Variable",
		variableName: filePathToUri(path),
	}
}

export function literalValueExpression(v:unknown) : Expression {
	if( typeof(v) == 'number' ) {
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralNumber",
			literalValue: v
		}
	} else if( typeof(v) == 'string' || isBlobLike1(v) ) {
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
			literalValue: v
		}
	} else {
		throw new Error(`${typeof(v)} values not yet supported by literalValueExpression`);
	}
}

const CC_SMALL_A = "a".charCodeAt(0);
const CC_SMALL_Z = "z".charCodeAt(0);
const CC_BIG_A = "A".charCodeAt(0);
const CC_BIG_Z = "Z".charCodeAt(0);
const CC_PLUS = "+".charCodeAt(0);
const CC_0 = "0".charCodeAt(0);
const CC_9 = "9".charCodeAt(0);
const CC_BIG_A_MINUS_10 = CC_BIG_A - 10;

function hexDigit(n:number) : string {
	n = n & 0xF;
	return String.fromCharCode(n + (n < 10 ? CC_0 : CC_BIG_A_MINUS_10));
}

export function makeDataUri(value:string|BlobLike1) : URI {
	if( typeof(value) == 'string' ) {
		value = blobLikeFrom(value);
	}
	
	const encoded = ["data:,"];
	const chunks = value.getChunkIterable();
	if( (chunks as Iterable<Uint8Array>)[Symbol.iterator] == undefined ) {
		// I don't expect to be URI-encoding literal fileblobs!
		throw new Error("makeDataUri only works on non-async BlobLike1s");
	}
	for( const chunk of (chunks as Iterable<Uint8Array>) ) {
		for( const b of chunk ) {
			if(
				(b >= CC_SMALL_A && b <= CC_SMALL_Z) ||
				(b >= CC_BIG_A && b <= CC_BIG_Z) ||
				(b >= CC_PLUS && b <= CC_9)
			) {
				encoded.push(String.fromCharCode(b));
			} else {
				encoded.push("%" + hexDigit(b >> 4) + hexDigit(b));
			}
		}
	}

	return encoded.join("");
}

// Like encodeURIComponent, but leave some things unencoded
// that don't need to be encoded for active: URIs
function encodeActiveUriComponent(c:string) : string {
	return encodeURIComponent(c).replaceAll("%2F", "/").replaceAll("%3A",":").replaceAll("%2C",",");
}

export function expressionToUri(expr:Expression) : URI {
	if( expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/Variable" ) {
		return expr.variableName;
	}
	if( expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/LiteralString" ) {
		return makeDataUri(expr.literalValue);
	}
	if( expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/LiteralNumber" ) {
		// This might be wrong lol
		return makeDataUri(""+expr.literalValue);
	}
	if( expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication" ) {
		const parts = [encodeActiveUriComponent(expr.functionRef)]
		for( const arg of expr.argumentExpressions ) {
			parts.push(arg.name + "@" + encodeActiveUriComponent(expressionToUri(arg.valueExpression)));
		}
		return "active:" + parts.join("+");
	}
	throw new Error("Don't know how to encode expression as URI: "+JSON.stringify(expr));
}

type ArgValueExpressionish = Expression|string|number;
function toExpression(v:ArgValueExpressionish) : Expression {
	if( typeof(v) == 'number' ) {
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralNumber",
			literalValue: v
		}
	} else if( typeof(v) == 'string' ) {
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
			literalValue: v
		}
	} else {
		return v;
	}
}
export function namedArgumentExpression(name:string, value:ArgValueExpressionish) : NamedValueExpression {
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
		name,
		valueExpression: toExpression(value)
	};
}
export function functionCallExpression(functionRef:string, ...argLists:(NamedValueExpression[]|Record<string,ArgValueExpressionish>)[]) : FunctionApplication {
	const argumentExpressions:NamedValueExpression[] = [];
	for( const args of argLists ) {
		if( Array.isArray(args) ) {
			for( const arg of args ) {
				argumentExpressions.push(arg);
			}
		} else {
			for( const k in args ) {
				argumentExpressions.push(namedArgumentExpression(
					k, args[k],
				));
			}
		}
	}
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
		functionRef,
		argumentExpressions
	}
}
