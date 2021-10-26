import { BufReader } from "https://deno.land/std@0.113.0/io/buffer.ts"
import { TextProtoReader } from "https://deno.land/std@0.113.0/textproto/mod.ts";

type SourceDisposition = "header"|"source";
type IncludeStyle = "quoted"|"angled"|"partner";

interface Collected {
	targetFile : string,
	targetName? : string,
	includeStyle? : IncludeStyle,
	disposition : SourceDisposition,
}

interface Include {
	sourceFile : string, // File from which the target is included
	sourceDisposition : SourceDisposition,
	targetIncludeName : string,
	includeStyle : IncludeStyle,
}

function dirname(fn:string):string {
	const dirf = fn.lastIndexOf('/');
	if( dirf == -1 ) return ".";
	return fn.substr(0,dirf);
}

function formatInclude(inc:Include) : string {
	if( inc.includeStyle == "quoted" ) {
		return `"${inc.targetIncludeName}"`;
	} else {
		return `<${inc.targetIncludeName}>`;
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
	return dir + "/" + rel;
}

class CCollector {
	public sourceFilesToBeAnalyzed : string[] = [];
	public includeDirs : string[] = [];
	public collected : Collected[] = [];
	public whitelist : RegExp[] = [];
	public blacklist : RegExp[] = [];
	public onNotFound : "error"|"ignore" = "error";

	protected filesAnalyzed : {[filename:string]: Collected} = {};
	protected filesEnqueued : {[filename:string]: boolean} = {};
	protected foundHeaders : {[name:string]: boolean} = {};

	async maybeEnqueue(file:string) : Promise<void> {
		if( this.filesAnalyzed[file] || this.filesEnqueued[file] ) return;
		this.filesEnqueued[file] = true;
		if( await fileExists(file) ) {
			console.info(`Adding ${file} to the queue to be analyzed`);
			this.sourceFilesToBeAnalyzed.push(file);
		}
	}

	async analyzeLine(line:string, sourceFile:string, sourceLineNumber:number, sourceDisposition:SourceDisposition) : Promise<void> {
		const m = /^\s*#include\s+(.*)/.exec(line);
		if( m == null ) return;
		const includeyThing = m[1];
		let n:RegExpExecArray|null;
		let include:Include|undefined;
		if( (n = /<([^>]+)>/.exec(includeyThing)) != null ) {
			include = {
				targetIncludeName: n[1],
				sourceFile,
				sourceDisposition,
				includeStyle: "angled",
			};
		} else if( (n = /"([^"]+)"/.exec(includeyThing)) != null ) {
			include = {
				targetIncludeName: n[1],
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

	async analyzeStream(reader:Deno.Reader, sourceFile:string, sourceDisposition:SourceDisposition) : Promise<void> {
		const textReader = new TextProtoReader(new BufReader(reader));
		let line:string|null;
		let lineNumber = 1;
		while( (line = await textReader.readLine()) != null ) {
			await this.analyzeLine(line, sourceFile, lineNumber, sourceDisposition);
			++lineNumber;
		}
	}

	async analyzeFile(file:string, disposition?:SourceDisposition, name?:string, includeStyle?:IncludeStyle) {
		if( this.filesAnalyzed[file] !== undefined ) {
			return;
		}

		if( disposition === undefined ) {
			if( /\.(?:h|hpp|hxx)$/i.exec(file) ) {
				disposition = "header";
			} else {
				disposition = "source";
			}
		}

		const reader = await Deno.open(file);
		try {
			await this.analyzeStream(reader, file, disposition);
			//console.info(`analyzeFile("${file}"): done analyzing stream}`);
		} finally {
			await reader.close();
		}
		const result = {
			targetFile: file,
			targetName: name,
			includeStyle,
			disposition: disposition,
		};
		this.filesAnalyzed[file] = result;
		this.collected.push(result);

		let m : RegExpExecArray|null;
		if( disposition == "header" && (m = /^(.*?)\.(?:h|hpp|hxx)$/.exec(file)) != null ) {
			await this.maybeEnqueue(m[1]+".c");
			await this.maybeEnqueue(m[1]+".cpp");
		}
		//console.info(`analyzeFile("${file}"): returning`);
	}

	async * find(filename:string, includeDirs:string[]) {
		for( const dir of includeDirs ) {
			const candidate = appendPath(dir, filename);
			if( await fileExists(candidate) ) yield candidate;
		}
	}

	shouldFollowInclude(inc:Include) : boolean {
		for( const regex of this.whitelist ) {
			if( regex.exec(inc.targetIncludeName) ) {
				return true;
			}
		}
		for( const regex of this.blacklist ) {
			if( regex.exec(inc.targetIncludeName) ) {
				return false;
			}
		}
		return true;
	}

	async analyzeInclude(inc:Include) {
		let includeDirs : string[];
		if( !this.shouldFollowInclude(inc) ) return;
		if( inc.includeStyle == "quoted" ) {
			includeDirs = [dirname(inc.sourceFile)];
		} else {
			includeDirs = this.includeDirs;
		}
		for await( const file of this.find(inc.targetIncludeName, includeDirs)) {
			this.analyzeFile(file, inc.sourceDisposition == "header" ? "header" : undefined, inc.targetIncludeName, inc.includeStyle);
			return;
		}
		if( this.onNotFound == "error" ) {
			throw new Error(`Couldn't find '${formatInclude(inc)}', which is referenced from ${inc.sourceFile}`);
		}
	}

	async collect() : Promise<void> {
		let file:string|undefined;
		while( (file = this.sourceFilesToBeAnalyzed.shift()) != undefined ) {
			console.info("Analyzing "+file);
			await this.analyzeFile(file);
		}
		//console.info("Collect done");
	}
}

if( import.meta.main ) {
	const ccollector = new CCollector();
	for( const arg of Deno.args ) {
		let m : RegExpExecArray|null;
		if( !arg.startsWith("-") ) {
			ccollector.sourceFilesToBeAnalyzed.push(arg.replaceAll('\\','/'));
		} else if( (m = /^--include-dir=(.*)$/.exec(arg)) != null ) {
			ccollector.includeDirs.push(m[1]);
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
	await ccollector.collect();
	for( const collected of ccollector.collected ) {
		console.info(`${collected.targetFile} as ${collected.targetName} (${collected.disposition}, ${collected.includeStyle})`);
	}
}
