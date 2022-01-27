import { BufReader } from "https://deno.land/std@0.113.0/io/buffer.ts"
import { TextProtoReader } from "https://deno.land/std@0.113.0/textproto/mod.ts";
import { fileExists } from "./_fsutil.ts"
import { dirname, appendPath } from './_pathutil.ts';

type SourceDisposition = "header"|"source";
type IncludeStyle = "quoted"|"angled"|"associated-source"|"root";

interface RelativePath {
	/** Path of direrctory */
	dir: string,
	/** The relative part of the path (may contain '/'s) */
	relativePath: string,
	/** The full path */
	fullPath: string,
}

export interface Collected {
	targetFile: RelativePath,
	disposition : SourceDisposition,
}

interface Include {
	sourceFile: RelativePath,
	sourceDisposition : SourceDisposition,
	targetName : string,
	includeStyle : IncludeStyle,
}

function splitLastPathSegment(fn:string, defaultDir="."):RelativePath {
	const dirf = fn.lastIndexOf('/');
	if( dirf == -1 ) [defaultDir, fn];
	return {
		dir: fn.substr(0,dirf),
		relativePath: fn.substr(dirf+1),
		fullPath: fn,
	};
}

function makeRelativePath(dirOrFullPath:string, relativePath:string|undefined=undefined):RelativePath {
	if( relativePath == undefined ) {
		return splitLastPathSegment(dirOrFullPath);
	} else {
		return {
			dir: dirOrFullPath,
			relativePath,
			fullPath: appendPath(dirOrFullPath, relativePath),
		}
	}
}

function makeRelativePathFromFile( sourceFile:RelativePath, targetNamee:string ) : RelativePath {
	const sourceRelativeDir = dirname( sourceFile.relativePath );
	return makeRelativePath( sourceFile.dir, appendPath(sourceRelativeDir, targetNamee) );
}

function formatInclude(inc:Include) : string {
	if( inc.includeStyle == "quoted" ) {
		return `"${inc.targetName}"`;
	} else {
		return `<${inc.targetName}>`;
	}
}

interface IncludeDir {
	dir : string,
	/**
	 * If any .h[pp] file is included from this directory
	 * that has a corresponding .c[pp] file,
	 * that means that .c[pp] file must be included in the project.
	*/
	collectAssociatedCpps : boolean,
}

/**
 * Walks through your C[++] source and header files to build up a list of every file that is used.
*/
export class CCollector {
	protected sourceFilesToBeAnalyzed : RelativePath[] = [];
	protected includeDirs : {[dir:string]: IncludeDir} = {};
	protected collected : Collected[] = [];
	public whitelist : RegExp[] = [];
	public blacklist : RegExp[] = [];
	public onNotFound : "error"|"warn"|"ignore" = "error";
	protected filesAnalyzed : {[filename:string]: Collected} = {};
	protected filesEnqueued : {[filename:string]: boolean} = {};
	protected foundHeaders : {[name:string]: boolean} = {};

	public addRoot(dir:string, name?:string|undefined) : void {
		const root = makeRelativePath(dir, name);
		this.sourceFilesToBeAnalyzed.push(root);
	}

	public addIncludeDir(includeDir:IncludeDir) {
		this.includeDirs[includeDir.dir] = includeDir;
	}

	protected async maybeAddSource(file:RelativePath) : Promise<void> {
		if( this.filesAnalyzed[file.fullPath] || this.filesEnqueued[file.fullPath] ) return;
		this.filesEnqueued[file.fullPath] = true;
		if( await fileExists(file.fullPath) ) {
			//console.info(`Adding ${file.fullPath} to the queue to be analyzed`);
			this.sourceFilesToBeAnalyzed.push(file);
		}
	}

	protected async analyzeLine(line:string, sourceFile:RelativePath, sourceLineNumber:number, sourceDisposition:SourceDisposition) : Promise<void> {
		const m = /^\s*#include\s+(.*)/.exec(line);
		if( m == null ) return;

		const includeyThing = m[1];
		let n:RegExpExecArray|null;
		let include:Include|undefined;
		if( (n = /<([^>]+)>/.exec(includeyThing)) != null ) {
			include = {
				targetName: n[1],
				sourceFile,
				sourceDisposition,
				includeStyle: "angled",
			};
		} else if( (n = /"([^"]+)"/.exec(includeyThing)) != null ) {
			include = {
				targetName: n[1],
				sourceFile,
				sourceDisposition,
				includeStyle: "quoted",
			};
		} else {
			console.warn(`Weird '${line}' at ${sourceFile}:${sourceLineNumber}`)
		}
		if( include !== undefined ) {
			await this.analyzeInclude(include);
		}
	}

	protected async analyzeStream(reader:Deno.Reader, sourceFile:RelativePath, sourceDisposition:SourceDisposition) : Promise<void> {
		const textReader = new TextProtoReader(new BufReader(reader));
		let line:string|null;
		let lineNumber = 1;
		while( (line = await textReader.readLine()) != null ) {
			await this.analyzeLine(line, sourceFile, lineNumber, sourceDisposition);
			++lineNumber;
		}
	}

	protected async analyzeFile(file:RelativePath, disposition?:SourceDisposition) : Promise<void> {
		if( this.filesAnalyzed[file.fullPath] !== undefined ) {
			//console.info(`${file.fullPath} already collected; skipping`);
			return;
		}

		//console.info(`Analyzing file (disposition=${disposition})`, file);

		if( disposition === undefined ) {
			if( /\.(?:h|hpp|hxx)$/i.exec(file.fullPath) ) {
				disposition = "header";
			} else {
				disposition = "source";
			}
		}

		const reader = await Deno.open(file.fullPath);
		try {
			await this.analyzeStream(reader, file, disposition);
			//console.info(`analyzeFile("${file}"): done analyzing stream}`);
		} finally {
			await reader.close();
		}
		const result : Collected = {
			targetFile: file,
			disposition: disposition,
		};
		this.filesAnalyzed[file.fullPath] = result;
		this.collected.push(result);

		let m : RegExpExecArray|null;
		const includeDir = this.includeDirs[file.dir];
		if( includeDir != undefined && includeDir.collectAssociatedCpps && (m = /^(.*?)\.(?:h|hpp|hxx)$/.exec(file.relativePath)) != null ) {
			await this.maybeAddSource(makeRelativePath(file.dir, m[1]+".c"));
			await this.maybeAddSource(makeRelativePath(file.dir, m[1]+".cpp"));
			await this.maybeAddSource(makeRelativePath(file.dir, m[1]+".cxx"));
		}
		//console.info(`analyzeFile("${file.fullPath}"): returning`);
	}

	protected async * find(relativePath:string, includeDirs:{[k:string]: IncludeDir}) : AsyncGenerator<RelativePath> {
		for( const k in includeDirs ) {
			const incDir = includeDirs[k];
			const candidate = makeRelativePath(incDir.dir, relativePath);
			if( await fileExists(candidate.fullPath) ) yield candidate;
		}
	}

	protected shouldFollowInclude(inc:Include) : boolean {
		for( const regex of this.whitelist ) {
			if( regex.exec(inc.targetName) ) {
				return true;
			}
		}
		for( const regex of this.blacklist ) {
			if( regex.exec(inc.targetName) ) {
				return false;
			}
		}
		return true;
	}

	protected async analyzeInclude(inc:Include) : Promise<void> {
		if( !this.shouldFollowInclude(inc) ) return;

		//console.info("Analyzing include", inc);

		const incDisposition:SourceDisposition|undefined = inc.sourceDisposition == "header" ? "header" : undefined;
		let searched : string[]|undefined;
		if( inc.includeStyle == "quoted" ) {
			const incFile : RelativePath = makeRelativePathFromFile(inc.sourceFile, inc.targetName);
			if( await fileExists(incFile.fullPath) ) {
				return this.analyzeFile(incFile, incDisposition);
			}
		} else {
			for await( const file of this.find(inc.targetName, this.includeDirs)) {
				return this.analyzeFile(file, incDisposition);
			}
			searched = Object.values(this.includeDirs).map(id => id.dir);
		}
		switch( this.onNotFound ) {
		case "error":
			throw new Error(
				`Couldn't find '${formatInclude(inc)}', which is referenced from ${inc.sourceFile.fullPath}`+
				(searched ? `; searched ${searched.join(', ')}` : '')
			);
		case "warn":
			console.warn(`Couldn't find '${formatInclude(inc)}', which is referenced from ${inc.sourceFile.fullPath}`);
			break;
		case "ignore":
			// Do nothing!
		}
	}

	public async collect() : Promise<Collected[]> {
		let file:RelativePath|undefined;
		while( (file = this.sourceFilesToBeAnalyzed.shift()) != undefined ) {
			//console.info("Analyzing "+file);
			await this.analyzeFile(file);
		}
		//console.info("Collect done");
		return this.collected;
	}
}

export default CCollector;
