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

function basename(fn:string):string {
	const dirf = fn.lastIndexOf('/');
	if( dirf == -1 ) return fn;
	return fn.substr(dirf+1);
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

//// What to do with it, huh?

export interface OutputTarget {
	includeHeaders : boolean,
	includeSource : boolean,
	path : string,
	type : "file"|"directory"|"flat-directory",
}

import {
	FSAction,
	SourceExpression,
} from 'SGP0019PACKAGES/fsaction@0.1/actions.ts';
import { expressionToFilePath, filePathToExpression } from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

function sourcePath(sourceExpression: SourceExpression) : string {
	const path = expressionToFilePath(sourceExpression);
	if( path == undefined ) throw new Error("Can't get source path from "+JSON.stringify(sourceExpression));
	return path;
}

import { multipleArguments as shellEscape } from 'https://deno.land/x/shell_escape@1.0.0/index.ts';

/** P0019 version A of the danducer API -- the pure functional one */

interface Danducer19AValue<S,T> {
	state: S,
	/**
	 * Value should normally be some squence type, such as a list or string,
	 * so that any number of results can be returned.
	 */
	value: T,
	done: boolean
}

type x = (a:number) => number;

type Danducer19A<SI,SO,I,O> = (i:Danducer19AValue<SI,I>) => Danducer19AValue<SO,O>;

/**
 * P0019, TypeScript version of a Danducer, more suited to the OO-style.
 * State is in the object that implements Danducer19B, and outputs are added
 * to a passed-in list instead of returned.
 */
interface Danducer19B<I,O> {
	handle(input:I[], isLast:boolean, output:O[]) : Promise<boolean>
}

function shellify(act:FSAction, into:string[]=[]) : string[] {
	switch( act.classRef ) {
	case "http://ns.nuke24.net/SynthGen2100/FSAction/SerialFSAction":
		for( const subAct of act.components ) {
			shellify(subAct, into);
		}
		return into;
	case "http://ns.nuke24.net/SynthGen2100/FSAction/MakeDirectory":
		into.push(shellEscape(['mkdir', '-p', act.targetPath]));
		return into;
	case "http://ns.nuke24.net/SynthGen2100/FSAction/RemoveFileOrDirectory":
		into.push(shellEscape(['rm', '-rf', act.targetPath]));
		return into;
	case "http://ns.nuke24.net/SynthGen2100/FSAction/WriteFile":
		into.push(shellEscape(['cp', sourcePath(act.sourceExpression), act.targetPath]));
		return into;
	case "http://ns.nuke24.net/SynthGen2100/FSAction/AppendFile":
		into.push(shellEscape(['cat', sourcePath(act.sourceExpression)])+" >> "+shellEscape([act.targetPath]));
		return into;
	default:
		throw new Error(`Don't know how to shellify ${act.classRef}`);
	}
}

function cmdEncodeArg(arg:string) {
	if( /^[a-zA-Z0-9_+]+$/.exec(arg) ) return arg;

	if( /\\"/.exec(arg) ) {
		throw new Error(`Don't know how to escape '${arg}'; it is too weird`);
	}

	return `"${arg.replaceAll('"','\\"')}"`;
}

function cmdEncode(...args:string[]) : string {
	return args.map(cmdEncodeArg).join(" ");
}

function cmdify(act:FSAction, into:string[]=[]) : string[] {
	switch( act.classRef ) {
	case "http://ns.nuke24.net/SynthGen2100/FSAction/SerialFSAction":
		for( const subAct of act.components ) {
			cmdify(subAct, into);
		}
		return into;
	case "http://ns.nuke24.net/SynthGen2100/FSAction/MakeDirectory":
		into.push(cmdEncode('md', act.targetPath.replaceAll('/','\\')));
		return into;
	case "http://ns.nuke24.net/SynthGen2100/FSAction/RemoveFileOrDirectory":
		into.push(cmdEncode('rmdir','/Q','/S',act.targetPath.replaceAll('/','\\')));
		return into;
	case "http://ns.nuke24.net/SynthGen2100/FSAction/WriteFile":
		into.push(cmdEncode("copy", sourcePath(act.sourceExpression).replaceAll('/','\\'), act.targetPath.replaceAll('/','\\')));
		return into;
	case "http://ns.nuke24.net/SynthGen2100/FSAction/AppendFile":
		into.push(cmdEncode('type', sourcePath(act.sourceExpression).replaceAll('/','\\'))+" >> "+cmdEncode(act.targetPath.replaceAll('/','\\')));
		return into;
	default:
		throw new Error(`Don't know how to shellify ${act.classRef}`);
	}
}

class ShellifyingFSActionHandler implements Danducer19B<FSAction,string> {
	handle(actions:FSAction[], isLast:boolean, outlines:string[]) : Promise<boolean> {
		for( const act of actions ) {
			shellify(act, outlines);
		}
		return Promise.resolve(isLast);
	}
}

class CmdifyingFSActionHandler implements Danducer19B<FSAction,string> {
	handle(actions:FSAction[], isLast:boolean, outlines:string[]) : Promise<boolean> {
		for( const act of actions ) {
			cmdify(act, outlines);
		}
		return Promise.resolve(isLast);
	}
}

class ConsumingHandler<I> implements Danducer19B<I,unknown> {
	constructor(protected mapper:(input:I)=>unknown|Promise<unknown>) { }

	async handle(inputs:I[], isLast:boolean, _outputs:unknown) : Promise<boolean> {
		for( const input of inputs ) {
			await this.mapper(input);
		}
		return isLast;
	}
}

/** Takes actions and produces a new and improved list! */
class FSActionMassager implements Danducer19B<FSAction,FSAction> {
	dirsMade : {[path:string]: string} = {};

	maybeMkdir(dir:string, into:FSAction[]) {
		if( this.dirsMade[dir] != undefined ) return;
		this.mkdir(dir, into);
	}

	mkdir(dir:string, into:FSAction[]) {
		into.push({
			classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/MakeDirectory",
			targetPath: dir
		});
		this.dirsMade[dir] = dir;
	}

	massage(act:FSAction, into:FSAction[]) : FSAction[] {
		switch(act.classRef) {
		case "http://ns.nuke24.net/SynthGen2100/FSAction/SerialFSAction":
			for( const component of act.components ) {
				this.massage(component, into);
			}
			return into;
		case "http://ns.nuke24.net/SynthGen2100/FSAction/AppendFile":
		// deno-lint-ignore no-fallthrough
		case "http://ns.nuke24.net/SynthGen2100/FSAction/WriteFile":
			this.maybeMkdir(dirname(act.targetPath), into);
		default:
			into.push(act);
			return into;
		}
	}

	handle(actions:FSAction[], isLast:boolean, output:FSAction[]) : Promise<boolean> {
		for( const act of actions ) this.massage(act, output);
		return Promise.resolve(isLast);
	}
}

async function pipe(source:Deno.Reader, dest:Deno.Writer) : Promise<number> {
	const buffer = new Uint8Array(65536);
	let totalCopied = 0;
	let read : number|null;
	while( (read = await source.read(buffer)) != null ) {
		totalCopied += await dest.write(buffer.slice(0,read));
	}
	return totalCopied;
}

async function readFileInto(sourceFile:string, dest:Deno.Writer) : Promise<number> {
	const source = await Deno.open(sourceFile, {read:true});
	const totalCopied = await pipe(source, dest);
	source.close();
	return totalCopied;
}

class ForRealFSActionHandler implements Danducer19B<FSAction,void> {
	async _handle(act:FSAction) : Promise<void> {
		console.info("Doing "+cmdify(act));

		switch(act.classRef) {
		case "http://ns.nuke24.net/SynthGen2100/FSAction/SerialFSAction":
			for( const component of act.components ) {
				await this._handle(component);
			}
			return;
		case "http://ns.nuke24.net/SynthGen2100/FSAction/MakeDirectory":
			return Deno.mkdir(act.targetPath, {recursive:true});
		case "http://ns.nuke24.net/SynthGen2100/FSAction/WriteFile":
			return Deno.copyFile(sourcePath(act.sourceExpression), act.targetPath);
		case "http://ns.nuke24.net/SynthGen2100/FSAction/AppendFile":
			return Deno.open(act.targetPath, {append: true, create: true}).then(
				w => readFileInto(sourcePath(act.sourceExpression), w).then(
					() => w.close(),
					(e:Error) => {
						w.close()
						//console.error(`Failed to append ${act.sourceFile} onto ${act.destFile}; deleting ${act.destFile}");
						//Deno.remove(act.destFile);
						return Promise.reject(e);
					}
				)
			);
		case "http://ns.nuke24.net/SynthGen2100/FSAction/RemoveFileOrDirectory":
			if( act.targetPath == '.' || act.targetPath == '' || act.targetPath == '/' ) {
				throw new Error(`Refusing to rm -rf '${act.targetPath}`);
			}
			console.log(shellify(act).join("; ")+" # Cancel now if wrong!");
			// return Deno.remove(act.targetPath, {recursive: false});
			return Promise.reject("rm -rf not implemented");
		default:
			return Promise.reject(`ForRealFSActionHandler#handle(${(act as FSAction).classRef}) not implemented lmao`);
		}		
		//await ;
		//await Deno.copyFile(item.targetFile.fullPath, targetFile);
		//await Deno.mkdir(dirname(this.file), {recursive:true});
		//const writer = await this.getWriter();
		//await readFileInto(item.targetFile.fullPath, writer);
	}

	async handle(actions:FSAction[], isLast:boolean, _output:void[]) : Promise<boolean> {
		for( const act of actions ) {
			await this._handle(act);
		}
		return isLast;
	}
}

export class DirOutputter implements Danducer19B<Collected,FSAction> {
	constructor(protected dir:string, protected flattening:boolean) { }

	handle(items:Collected[], isLast:boolean, output:FSAction[]) : Promise<boolean> {
		for( const item of items ) {
			const targetFile = appendPath(this.dir, this.flattening ? basename(item.targetFile.relativePath) : item.targetFile.relativePath);
			output.push({
				classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/WriteFile",
				sourceExpression: filePathToExpression(item.targetFile.fullPath),
				targetPath: targetFile
			});
		}
		return Promise.resolve(isLast);
	}
}

export class FileOutputter implements Danducer19B<Collected,FSAction> {
	constructor(protected file:string) {}

	handle(items:Collected[], isLast:boolean, output:FSAction[]) : Promise<boolean> {
		for( const item of items ) {
			output.push({
				classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/AppendFile",
				sourceExpression: filePathToExpression(item.targetFile.fullPath),
				targetPath: this.file
			});
		}
		return Promise.resolve(isLast);
	}
}

function makeCollectedHandler(targ:OutputTarget) : Danducer19B<Collected,FSAction> {
	switch( targ.type ) {
	case "directory": return new DirOutputter(targ.path, false);
	case "file": return new FileOutputter(targ.path);
	case "flat-directory": return new DirOutputter(targ.path, true);
	}
}

class ComposedDanducer19B<I,X,O> implements Danducer19B<I,O> {
	constructor(protected a:Danducer19B<I,X>, protected b:Danducer19B<X,O>) { }

	async handle(inputs:I[], isLast:boolean, outputs:O[]) : Promise<boolean> {
		const intermediates : X[] = [];
		const isLastA = await this.a.handle(inputs, isLast, intermediates);
		const isLastB = await this.b.handle(intermediates, isLastA, outputs);
		return isLast || isLastA || isLastB;
	}
}

type CCollectRunMode = "print-help"|"list"|"emit-sh-commands"|"emit-cmd-commands"|"do";

function makeFinalActionHandler(mode:CCollectRunMode) : Danducer19B<FSAction,unknown> {
	switch( mode ) {
	case "emit-sh-commands":
		return new ComposedDanducer19B(
			new ShellifyingFSActionHandler(),
			new ConsumingHandler(console.log),
		);
	case "emit-cmd-commands":
		return new ComposedDanducer19B(
			new CmdifyingFSActionHandler(),
			new ConsumingHandler(console.log),
		);
	case "do":
		return new ForRealFSActionHandler()
	default:
		throw new Error(`Can't make FSAction handler for mode '${mode}'`)
	}
}

function normalizeFilename(fn:string) : string {
	fn = fn.replaceAll('\\','/');
	let m : RegExpExecArray|null;
	// Change drive letters to uppercase
	if( (m = /^([a-z]):\/(.*)$/.exec(fn)) !== null ) {
		fn = m[1].toUpperCase() + ":/" + fn;
	}
	// Remove duplicate slashes
	fn = fn.replace(/\/\/+/g, '/');
	// Remove trailing slashes
	if( (m = /^(.*?)\/+$/.exec(fn)) !== null ) {
		fn = m[1];
	}
	return fn;
}

if( import.meta.main ) {
	const selfName = basename(Deno.mainModule);
	let clearOutput = false;
	const outputTargets : OutputTarget[] = [];
	const ccollector = new CCollector();
	let mode : CCollectRunMode = "emit-sh-commands";
	
	//console.info(Deno.args);

	for( const arg of Deno.args ) {
		let m : RegExpExecArray|null;
		if( !arg.startsWith("-") ) {
			ccollector.addRoot(arg.replaceAll('\\','/'));
		} else if( (m = /^--include-dir=(.*)$/.exec(arg)) != null ) {
			ccollector.addIncludeDir({
				dir: normalizeFilename(m[1]), collectAssociatedCpps: false,
			});
		} else if( (m = /^--include\+source-dir=(.*)$/.exec(arg)) != null ) {
			ccollector.addIncludeDir({
				dir: normalizeFilename(m[1]), collectAssociatedCpps: true,
			});
		} else if( (m = /^--ignore-included=(.*)$/.exec(arg)) != null ) {
			ccollector.blacklist.push(new RegExp(escapeRegex(m[1])));
		} else if( (m = /^--ignore-included-regex=(.*)$/.exec(arg)) != null ) {
			ccollector.blacklist.push(new RegExp(m[1]));
		} else if( arg == '--ignore-missing' ) {
			ccollector.onNotFound = "ignore";
		} else if( (m = /^--include-included-regex=(.*)$/.exec(arg)) != null ) {
			ccollector.whitelist.push(new RegExp(m[1]));
		} else if( arg == '--clear-output' ) {
			clearOutput = true;
		} else if( arg == "--emit-sh-commands" ) {
			mode = "emit-sh-commands";
		} else if( arg == "--emit-cmd-commands" ) {
			mode = "emit-cmd-commands";
		} else if( arg == "--do" ) {
			mode = "do";
		} else if( arg == "--list" ) {
			mode = "list";
		} else if( (m = /^--(?<flattening>flattened-)?(?:(?<which>header|source)-)?output-(?<type>file|dir)=(?<path>.*)/.exec(arg)) != null ) {
			const which:string = m.groups!.which;
			const flattening:boolean = m.groups!.flattening != undefined;
			outputTargets.push({
				includeHeaders: which == undefined || which == "header",
				includeSource: which == undefined || which == "source",
				type: m.groups!.type == "file" ? "file" : flattening ? "flat-directory" : "directory",
				path: m.groups!.path,
			});
		} else if( arg == '--help' ) {
			mode = "print-help";
		} else {
			console.error(`Error: Unrecognized argument ${arg}`);
			Deno.exit(1);
		}
	}

	if( mode == "print-help" ) {
		console.log(`${selfName}: Analyze C/C++ source and header files, deriving dependency`);
		console.log("information from #includes");
		console.log();
		console.log(`Usage: deno run --allow-read [--allow-write] ${selfName} <options> <root source files>`);
		console.log();
		console.log("Options:")
		console.log("  --help                     ; print help");
		console.log("  --include-dir=<dir>        ; find header files in <dir>");
		console.log("  --include+source-dir=<dir> ; find header files in <dir>, and treat any");
		console.log("                             ; associated (by name) .c[pp] files as dependencies");
		console.log("  --ignore-missing           ; disregard references to not-found header files");
		console.log("  --source-output-file=<fil> ; concatenate all source files to <fil>")
		console.log("  --header-output-dir=<dir>  ; copy all headers into <dir>")
		console.log("Output modes:");
		console.log("  --list                     ; List dependencies as JSON lines")
		console.log("  --emit-sh-commands         ; Emit an sh script to copy files");
		console.log("  --emit-cmd-commands        ; Emit a Window cmd (i.e. .bat) script to copy files");
		console.log("  --do                       ; Go ahead and actually do the I/O");
		Deno.exit(0);
	}
	const collected = await ccollector.collect();

	if( mode == "list" ) {
		for( const col of collected ) {
			console.log(JSON.stringify(col));
		}
		Deno.exit(0);
	}

	if( outputTargets.length == 0 ) {
		console.warn("Warning: No output targets specified");
	}

	const chandlers : Danducer19B<Collected,FSAction>[] = outputTargets.map(makeCollectedHandler);

	const actions : FSAction[] = [];

	if( clearOutput ) {
		for( const targ of outputTargets ) {
			actions.push({classRef:"http://ns.nuke24.net/SynthGen2100/FSAction/RemoveFileOrDirectory", targetPath:targ.path});
		}
	}

	for( const item of collected ) {
		for( const o in outputTargets ) {
			const targ = outputTargets[o];
			const chand = chandlers[o];
			const yummy = item.disposition == "header" ? targ.includeHeaders : targ.includeSource;
			if( yummy ) {
				await chand.handle([item], false, actions);
			}
		}
	}
	for( const chand of chandlers ) {
		await chand.handle([], true, actions);
	}
	
	const finalActionHandler : Danducer19B<FSAction,unknown> = makeFinalActionHandler(mode);
	const actionHandler : Danducer19B<FSAction,unknown> = new ComposedDanducer19B(
		new FSActionMassager,
		finalActionHandler,
	);
	
	await actionHandler.handle(actions, true, []);
}
