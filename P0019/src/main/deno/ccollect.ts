import { BufReader } from "https://deno.land/std@0.113.0/io/buffer.ts"
import { TextProtoReader } from "https://deno.land/std@0.113.0/textproto/mod.ts";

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

interface Collected {
	targetFile: RelativePath,
	//targetName : string,
	//includeStyle : IncludeStyle,
	disposition : SourceDisposition,
}

interface Include {
	sourceFile: RelativePath,
	sourceDisposition : SourceDisposition,
	targetName : string,
	includeStyle : IncludeStyle,
}

function dirname(fn:string):string {
	const dirf = fn.lastIndexOf('/');
	if( dirf == -1 ) return ".";
	return fn.substr(0,dirf);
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

function escapeRegex(str:string) {
    return str.replace(/[-\/\\^$*+?.()|[\]{}]/g, '\\$&');
}

function fileExists(file:string) : Promise<boolean> {
	return Deno.stat(file).then(
		(_stat) => true,
		(err:Error) => {
			if( err.name != "NotFound" ) {
				console.warn(err);
			}
			return false;
		}
	);
}

function appendPath(dir:string, rel:string) : string {
	dir = dir.replaceAll('\\','/');
	rel = rel.replaceAll('\\','/');
	while( dir.endsWith('/') ) dir = dir.substring(0,dir.length-1);
	let z : number;
	while( rel.startsWith("../") && (z = dir.lastIndexOf('/')) != -1 ) {
		rel = rel.substr(3);
		dir = dir.substr(0, z);
	}
	if( rel == "" ) return dir;
	return dir + "/" + rel;
}

interface IncludeDir {
	dir : string,
	collectAssociatedCpps : boolean,
}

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
			//includeStyle: includeStyle ?? "root",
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
		if( inc.includeStyle == "quoted" ) {
			const incFile : RelativePath = makeRelativePathFromFile(inc.sourceFile, inc.targetName);
			if( await fileExists(incFile.fullPath) ) {
				return this.analyzeFile(incFile, incDisposition);
			}
		} else {
			for await( const file of this.find(inc.targetName, this.includeDirs)) {
				return this.analyzeFile(file, incDisposition);
			}
		}
		switch( this.onNotFound ) {
		case "error":
			throw new Error(`Couldn't find '${formatInclude(inc)}', which is referenced from ${inc.sourceFile}`);
		case "warn":
			console.warn(`Couldn't find '${formatInclude(inc)}', which is referenced from ${inc.sourceFile}`);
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

if( import.meta.main ) {
	const ccollector = new CCollector();
	for( const arg of Deno.args ) {
		let m : RegExpExecArray|null;
		if( !arg.startsWith("-") ) {
			ccollector.addRoot(arg.replaceAll('\\','/'));
		} else if( (m = /^--include-dir=(.*)$/.exec(arg)) != null ) {
			ccollector.addIncludeDir({
				dir: m[1], collectAssociatedCpps: false,
			});
		} else if( (m = /^--include\+source-dir=(.*)$/.exec(arg)) != null ) {
			ccollector.addIncludeDir({
				dir: m[1], collectAssociatedCpps: true,
			});
		} else if( (m = /^--header-output-dir=(.*)$/.exec(arg)) != null ) {
			// TODO...
		} else if( (m = /^--source-output-dir=(.*)$/.exec(arg)) != null ) {
			// TODO...
		} else if( (m = /^--source-output-file=(.*)$/.exec(arg)) != null ) {
			// TODO (concatenate all source files together!)
		} else if( (m = /^--ignore-included=(.*)$/.exec(arg)) != null ) {
			ccollector.blacklist.push(new RegExp(escapeRegex(m[1])));
		} else if( (m = /^--ignore-included-regex=(.*)$/.exec(arg)) != null ) {
			ccollector.blacklist.push(new RegExp(m[1]));
		} else if( arg == '--ignore-missing' ) {
			ccollector.onNotFound = "ignore";
		} else if( (m = /^--include-included-regex=(.*)$/.exec(arg)) != null ) {
			ccollector.whitelist.push(new RegExp(m[1]));
		} else {
			console.error(`Error: Unrecognized argument ${arg}`);
			Deno.exit(1);
		}
	}
	const collected = await ccollector.collect();
	for( const item of collected ) {
		console.info(`${item.targetFile.fullPath} as ${item.targetFile.relativePath} (${item.disposition})`);
	}
	// TODO: Do something with it
}
