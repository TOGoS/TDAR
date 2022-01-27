const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");

export type URI           = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/URI"};
export type FilePath      = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/FilePath"};

export default function uriToFilePath(uri:URL|URI) : FilePath {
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
