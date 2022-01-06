//// TOGVM[-like] expression classes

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

export type Expression = VariableExpression|FunctionApplication|LiteralStringExpression;

export type FileURN = `file:${string}`;

// What I'm going for here with SHA-1 URN is 'something that can be stored into the repository'.
// Every ActiveResolver must have a repository into which to store results!
// Conceivably we could allow other schemes, but I don't want to deal with the parameterization right now.
export type SHA1URN = `urn:sha1:${string}` | `urn:bitprint:${string}`;
const SHA1URN_REGEX = /^urn:(?:sha1|bitprint):([a-zA-Z2-7]{32})/;

export interface FileExpression extends VariableExpression {
	variableName: FileURN
}
export interface SHA1URNExpression extends VariableExpression {
	variableName: SHA1URN
}
export interface RDFSubjectExpression<U extends string> extends VariableExpression {
	variableName: `x-rdf-subject:${U}`
}

//// Utilities for recognition and manipulation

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

export function uriToFilePath(uri:URI) : FilePath|undefined {
	return uri.startsWith("file:") ? decodeURIComponent(uri.substring(5)) : undefined;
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
export function isSha1UrnExpression(expr:Expression) : expr is SHA1URNExpression {
	return expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/Variable" &&
		SHA1URN_REGEX.exec(expr.variableName) != null;
}

export function filePathToUri(path:FilePath) : string {
	path = path.replaceAll('\\','/');
	if( path.startsWith("//") ) {
		// Oooh a network path
	} else if( path.startsWith("/") ) {
		path = "//" + path;
	} else {
		// Presumably a Windows path like "C:/something or other";
		path = "///" + path;
	}
	return "file:" + encodeURIComponent(path).replaceAll('%2F','/');
}
export function filePathToExpression(path:FilePath) : Expression {
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/Variable",
		variableName: filePathToUri(path),
	}
}

export function literalValueExpression(v:unknown) : Expression {
	if( typeof(v) == 'string' || typeof(v) == 'number' ) {
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
			literalValue: ""+v
		}
	} else {
		throw new Error(`${typeof(v)} values not yet supported by literalValueExpression`);
	}
}
