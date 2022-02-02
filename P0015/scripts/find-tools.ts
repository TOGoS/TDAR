#!/usr/bin/env deno run --allow-read

type FilePath = string;

const vcToolsLinkExePattern = "${drive-letters}/Program Files (x86)/Microsoft Visual Studio/*/Community/VC/Tools/MSVC/*/bin/Hostx64/x64/link.exe";
const pythonExePattern = "${drive-letters}/*/python.exe";
const kernel32LibPattern = "${drive-letters}/Program Files (x86)/Windows Kits/10/Lib/*/um/x64/kernel32.lib";
const libucrtLibPattern = "${drive-letters}/Program Files (x86)/Windows Kits/10/Lib/*/ucrt/x64/libucrt.lib";
const libcmtLibPattern = "${drive-letters}/Program Files (x86)/Microsoft Visual Studio/*/Community/VC/Tools/MSVC/*/lib/x64/libcmt.lib";
const jukeboxSdkDirPattern = "${drive-letters}/apps/JukeboxSDK_420_132_Win/SDK";
const re2dRenderExePattern = "${drive-letters}/apps/JukeboxSDK_420_132_Win/RE2DRender/RE2DRender/RE2DRender.exe";

interface FileSearchPatternVariable {
	classRef: "x:PatternVariable",
	variableName: string
}

type FileSearchPatternNode = string|FileSearchPatternVariable;
type FileSearchPattern = FileSearchPatternNode[];

function parseFileSearchPatternSegment(seg:string) : FileSearchPatternNode {
	let m : RegExpExecArray|null;
	if( seg == "*" ) {
		return {classRef: "x:PatternVariable", variableName: "any"};
	} else if( (m = /^\$\{(.*?)\}$/.exec(seg)) != null ) {
		return {classRef: "x:PatternVariable", variableName: m[1]};
	} else {
		return seg;
	}
}

function parseFileSearchPattern(pattern:string) {
	return pattern.split("/").map(parseFileSearchPatternSegment)
}

function handleFileError( e:Error ) : void {
	if( e.name == "NotFound" ) {
		// expected!  carry on.
	} else {
		console.error(e);
	}
}

// TODO: Can I make this return an async iterable?
async function findFilesMatching2(roots:string[], pattern:FileSearchPattern, index:number, into:string[]) : Promise<void> {
	if( index == pattern.length ) {
		for( const r in roots ) {
			//console.error(`Found ${roots[r]}!`);
			into.push(roots[r]);
		}
		return;
	}

	const node = pattern[index];
	if( typeof(node) == 'string' ) {
		const newRoots : string[] = [];
		let statsResultPromise = Promise.resolve();
		for( const r in roots ) {
			const potentialNewRoot = roots[r] + "/" + node;
			const statResultPromise = Deno.stat(potentialNewRoot).then(_fileInfo => {
				newRoots.push(potentialNewRoot);
			}, handleFileError);
			statsResultPromise = statsResultPromise.then(() => statResultPromise);
		}
		await statsResultPromise;
		return findFilesMatching2(newRoots, pattern, index+1, into);
	} else if( node.classRef == "x:PatternVariable" && node.variableName == "any" ) {
		const newRoots : string[] = [];
		let searchPromise = Promise.resolve();
		for( const r in roots ) {
			const root = roots[r];
			const entries = Deno.readDir(root+"/"); // "C:"" gives wrong result, but "C:/"" works
			const findSubDirsPromise = (async () : Promise<void> => {
				try {
					for await (const fn of entries) {
						if( fn.name == "." || fn.name == ".." ) {
							// Ignore!
						} else {
							newRoots.push(root + "/" + fn.name);
						}
					}
				} catch( e ) {
					handleFileError(e);
				}
			})();
			searchPromise = searchPromise.then(() => findSubDirsPromise);
		}
		await searchPromise;
		return findFilesMatching2(newRoots, pattern, index+1, into);
	} else if( node.classRef == "x:PatternVariable" && node.variableName == "drive-letters" ) {
		const newRoots : string[] = [];
		for( let i=0; i<26; ++i ) {
			newRoots.push( String.fromCharCode(65+i)+":" );
		}
		return findFilesMatching2(newRoots, pattern, index+1, into);
	} else {
		throw new Error(`Don't know how to find '${node.variableName}'`);
	}
}

function findFilesMatching(roots:string[], pattern:string|FileSearchPattern):Promise<string[]> {
	if(typeof(pattern) == "string") pattern = parseFileSearchPattern(pattern);

	const results : string[] = [];
	return findFilesMatching2(roots, pattern, 0, results).then(() => results);
}

function last<T>(list:T[], errorMessage:string):T {
	if( list.length == 0 ) {
		throw new Error(errorMessage);
	}
	return list[list.length-1];
}

function dirname(fn:string):string {
	const i = fn.lastIndexOf('/');
	if( i == -1 ) {
		throw new Error(`dirname('${fn}'): It has no directory component!`);
	}
	return fn.substr(0, i);
}

interface EnvironmentVariableDefault {
	classRef : "x:EnvironmentVariableDefault",
	variableName : string;
	defaultValue : string;
}
interface EnvironmentVariableRequire {
	classRef : "x:EnvironmentVariableRequire",
	variableName : string;
}
interface CompoundStatement {
	classRef : "x:CompoundStatement",
	statements : ScriptStatement[],
	spacing? : number
}
interface LiteralStatement {
	classRef : "x:LiteralStatement",
	textLines : string[],
}
type ScriptStatement = CompoundStatement|EnvironmentVariableDefault|EnvironmentVariableRequire|LiteralStatement;

type TextSink = (text:string)=>void;

function emitBatLine(line:string, emitter:TextSink):void {
	emitter(line);
	emitter("\r\n");
}

function batEscape(str:string):string {
	return str.replaceAll('"','\\"');
}

function emitBatStatement(statement:ScriptStatement, emitter:TextSink):void {
	let first = true;
	switch(statement.classRef) {
	case "x:CompoundStatement":
		for( const subStatement of statement.statements ) {
			if( !first && statement.spacing ) {
				for( let i=0; i<statement.spacing; ++i ) {
					emitBatLine("", emitter);
				}
			}
			emitBatStatement(subStatement, emitter);
			first = false;
		}
		break;
	case "x:LiteralStatement":
		for( const line of statement.textLines ) {
			emitBatLine(line, emitter);
		}
		break;
	case "x:EnvironmentVariableDefault":
		emitBatLine(`if not defined ${statement.variableName} set "${statement.variableName}=${batEscape(statement.defaultValue)}"`, emitter);
		break;
	case "x:EnvironmentVariableRequire":
		emitBatLine(`if not defined ${statement.variableName} (echo Error: ${statement.variableName} not defined >&2 && set jaja_usage_errors=1)`, emitter);
		break;
		
	}
}
const batHeader : ScriptStatement = {
	classRef : "x:LiteralStatement",
	textLines : [
		"set jaja_self_name=%~nx0",
	]
};
const batUsageBlockHeader : ScriptStatement = {
	classRef: "x:LiteralStatement",
	textLines: [
		"set jaja_usage_errors=0"
	]
};
const batUsageBlockFooter : ScriptStatement = {
	classRef: "x:LiteralStatement",
	textLines: [
		"if \"%jaja_usage_errors%\" == \"0\" goto jaja_no_usage_errors",
		"echo %jaja_self_name%: Aborting due to aforementioned problems >&2",
		"exit /B 1",
		"",
		":jaja_no_usage_errors",
	]
};

async function xaag(variableName:string, exePattern:string, upness=0) : Promise<ScriptStatement> {
	const found = await findFilesMatching([], exePattern);
	if( found.length == 0 ) {
		return {
			classRef: "x:EnvironmentVariableRequire",
			variableName,
		}
	} else {
		let file = last(found.sort(), "Couldn't find any link.exes!");
		while( upness > 0 ) {
			file = dirname(file);
			--upness;
		}
		return {
			classRef: "x:EnvironmentVariableDefault",
			variableName,
			defaultValue: file.replaceAll('/','\\'),
		}
	}
}

async function findFile(pathPattern:string, upness=0) : Promise<FilePath> {
	const found = await findFilesMatching([], pathPattern);
	let file = last(found.sort(), `Couldn't find any file matching '${pathPattern}'`);
	while( upness > 0 ) {
		file = dirname(file);
		--upness;
	}
	return file;
}


function statementBlock(statements:ScriptStatement[], spacing=0) : ScriptStatement {
	return {
		classRef: "x:CompoundStatement",
		statements,
		spacing
	}
}

export async function generateEnvBat() : Promise<ScriptStatement> {
	return statementBlock([
		batHeader,
		batUsageBlockHeader,
		statementBlock([
			await xaag("VS_TOOLS_DIR", vcToolsLinkExePattern, 1),
			await xaag("PYTHON_EXE", pythonExePattern),
			await xaag("KERNEL32_LIB_DIR", kernel32LibPattern, 1),
			await xaag("LIBUCRT_LIB_DIR", libucrtLibPattern, 1),
			await xaag("LIBCMT_LIB_DIR", libcmtLibPattern, 1),
			await xaag("JUKEBOX_SDK_DIR", jukeboxSdkDirPattern),
			await xaag("RE2DRENDER_EXE", re2dRenderExePattern),
		]),
		batUsageBlockFooter,
		{
			classRef: "x:EnvironmentVariableDefault",
			variableName: "LIB",
			defaultValue: "%KERNEL32_LIB_DIR%;%LIBUCRT_LIB_DIR%;%LIBCMT_LIB_DIR%"
		},
	], 1);
}

export function getMsvcBinPath() : Promise<FilePath> {
	return findFile(vcToolsLinkExePattern, 1);
}

export function getBinPathsForBuild45() : Promise<FilePath[]> {
	return Promise.all([getMsvcBinPath()]);
}

function getKernel32LibDir() : Promise<FilePath> {
	return findFile(kernel32LibPattern, 1);
}
function getLibucrtLibDir() : Promise<FilePath> {
	return findFile(libucrtLibPattern, 1);
}
function getLibcmtLibDir() : Promise<FilePath> {
	return findFile(libcmtLibPattern, 1);
}
export function getLibPathsForBuild45() : Promise<FilePath[]> {
	return Promise.all([
		getKernel32LibDir(),
		getLibucrtLibDir(),
		getLibcmtLibDir(),
	]);
}

function joinPaths(paths:string[]) : string {
	return paths.map(path => path.replaceAll("/","\\")).join(";");
}

export async function getEnvVarsForBuild45() : Promise<Record<string,string>> {
	return {
		"PATH": await getBinPathsForBuild45().then(joinPaths),
		"LIB": await getLibPathsForBuild45().then(joinPaths),
	}
}

if( import.meta.main ) {
	const textEncoder = new TextEncoder;

	emitBatStatement(await generateEnvBat(), (text:string) => Deno.stdout.write(textEncoder.encode(text)));
}
