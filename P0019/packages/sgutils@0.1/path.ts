const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");

export type URI           = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/URI"};
export type FilePath      = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/FilePath"};

export function basename(fn:string):string {
	const dirf = fn.lastIndexOf('/');
	if( dirf == -1 ) return fn;
	return fn.substring(dirf+1);
}

export function dirname(fn:string):string {
	const dirf = fn.lastIndexOf('/');
	if( dirf == -1 ) return ".";
	return fn.substring(0,dirf);
}

export function appendPath(dir:string, rel:string) : string {
	dir = dir.replaceAll('\\','/');
	rel = rel.replaceAll('\\','/');
	while( dir.endsWith('/') ) dir = dir.substring(0,dir.length-1);
	let z : number;
	while( rel.startsWith("../") && (z = dir.lastIndexOf('/')) != -1 ) {
		rel = rel.substring(3);
		dir = dir.substring(0, z);
	}
	if( rel == "" ) return dir;
	return dir + "/" + rel;
}

export function uriToFilePath(uri:URL|URI) : FilePath {
	uri = ""+uri;
	if( !uri.startsWith("file:") ) {
		throw new Error(`${uri} doesn't start with "file:" and therefore cannot be interpreted as a file path`);
	}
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

/**
 * Use this when you want to refer to a file relative to the script.
 * Deno std functions don't handle Windows paths correctly.
 * moduleRelativePath(import.meta.url, "some-file.txt")
 * @param scriptUri e.g. file:///C:/foo/bar/baz.ts
 * @param relativePath e.g. my-file.txt
 * @returns e.g. C:/foo/bat/my-file.txt
 */
export function moduleRelativePath(scriptUri:URI, relativePath:string) {
	return appendPath(dirname(uriToFilePath(scriptUri)), relativePath);
}
