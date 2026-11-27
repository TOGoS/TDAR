import {
	SourceExpression,
	FSAction,
	expressionToFilePath,
	FilePath,
	isBlobLike1,
} from './actions.ts';
import { readonlify, removeFile, makeFileRemovalFunction } from './_util/readonlify.ts';

interface Logger {
	log(message:string, ...stuff:unknown[]) : void;
}

interface EnvLike {
	get(key: string): string | undefined;
}

function prettyCmdArg(arg:string|URL) : string {
	arg = ""+arg;
	if( /^[A-Za-z0-9_\+\-\.]+$/.exec(arg) ) {
		return arg;
	} else {
		return `"${arg.replaceAll('\\','\\\\').replaceAll('"','\"')}"`;
	}
}

function prettyCmd(cmd:readonly (string|URL)[]) : string {
	return cmd.map(prettyCmdArg).join(' ');
}

async function runCmdAndRequireSuccess(opts:Deno.RunOptions, otherOpts:{logger?: Logger}={}) : Promise<void> {
	const additionalInfos : string[] = [];
	if( opts.cwd ) additionalInfos.push(`cwd: ${prettyCmdArg(opts.cwd)}`);
	if( opts.env ) additionalInfos.push("custom env");
	const cmdInfoStr = "`"+prettyCmd(opts.cmd)+"`" + (additionalInfos.length == 0 ? "" : " (" + additionalInfos.join(", ") + ")");
	if(otherOpts.logger) otherOpts.logger.log(`Running ${cmdInfoStr}...`);
	let status : Deno.ProcessStatus;
	try {
		const proc = await Deno.run(opts);
		status = await proc.status();
		proc.close();
	} catch( e ) {
		const message = e.message || ""+e;
		throw new Error(`Failed to run command: ${cmdInfoStr}: ${message}`);
	}
	if( !status.success ) {
		throw new Error(`${cmdInfoStr} exited with status ${status.code}`);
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

async function writeFile(source:SourceExpression, targetPath:FilePath, options:Deno.WriteFileOptions)
	: Promise<void>
{
	const w = await Deno.open(targetPath, options);
	try {
		const sourcePath = expressionToFilePath(source);
		if( sourcePath != undefined ) {	
			await readFileInto(sourcePath, w);
		} else if( source.classRef == "http://ns.nuke24.net/TOGVM/Expression/LiteralString" ) {
			const te = new TextEncoder;
			const value = source.literalValue;
			if( typeof value === 'string' ) {
				await w.write(te.encode());
			} else if( isBlobLike1(value) ) {
				for await( const chunk of value.getChunkIterable(new Uint8Array(0)) ) {
					await w.write(chunk);
				}
			}
		} else {
			throw new Error("Don't know how to ")
		}
	} finally {
		w.close();
	}
}

interface Stattish {
	exists: boolean,
	isFile: boolean,
	isDirectory: boolean,
	isSymlink: boolean,
	size: number
}

async function stattish(path:FilePath) : Promise<Stattish> {
	try {
		const stat = await Deno.stat(path);
		return {
			exists: true,
			isFile: stat.isFile,
			isDirectory: stat.isDirectory,
			isSymlink: stat.isSymlink,
			size: stat.size,
		}
	} catch( e ) {
		if( e.name == "NotFound" ) {
			return {
				exists: false,
				isFile: false,
				isDirectory: false,
				isSymlink: false,
				size: 0,
			}
		}
		throw e;
	}
}

class FSAssertionFailure extends Error {}

function checkFileAttributeEquals<T>(expected:T|undefined, actual:T, attrName:string, errors:string[]) {
	if( expected === undefined || expected == actual ) return;
	errors.push(`${attrName} = ${actual}, but expected ${expected}`);
}

export interface RunnerOptions {
	fileRemovalFunction? : (path:FilePath) => Promise<void>;
}

export default class Runner {
	protected fileRemovalFunction : (path:FilePath) => Promise<void>;

	constructor(opts:RunnerOptions={}) {
		this.fileRemovalFunction = opts.fileRemovalFunction ?? removeFile;
	}

	async handle(act:FSAction) : Promise<void> {
		switch(act.classRef) {
		case "http://ns.nuke24.net/SynthGen2100/FSAction/SerialFSAction":
			for( const component of act.components ) {
				await this.handle(component);
			}
			return;
		case "http://ns.nuke24.net/SynthGen2100/FSAction/FallbackFSAction":
			{
				const messages : string[] = [];
				for( const strategy of act.alternatives ) {
					try {
						await this.handle(strategy);
						return;
					} catch( e ) {
						messages.push(""+e);
					}
				}
				const goalPhrase = act.goalDescription == undefined ? "FSAction alternatives" : `attempts to ${act.goalDescription}`;
				throw new Error(`All ${goalPhrase} failed:\n${messages.map(m => "- "+m.replaceAll("\n","\n  ")).join('\n')}`);
			}
		case "http://ns.nuke24.net/SynthGen2100/FSAction/MakeDirectory":
			return Deno.mkdir(act.targetPath, {recursive:true});
		case "http://ns.nuke24.net/SynthGen2100/FSAction/WriteFile":
			return writeFile(act.sourceExpression, act.targetPath, {
				create: true,
				append: false,
			});
		case "http://ns.nuke24.net/SynthGen2100/FSAction/AppendFile":
			return writeFile(act.sourceExpression, act.targetPath, {
				create: true,
				append: true,
			});
		case "http://ns.nuke24.net/SynthGen2100/FSAction/RemoveFile":
			return this.fileRemovalFunction(act.targetPath);
		case "http://ns.nuke24.net/SynthGen2100/FSAction/RemoveFileOrDirectory":
			if( act.targetPath == '.' || act.targetPath == '' || act.targetPath == '/' ) {
				throw new Error(`Refusing to rm -rf '${act.targetPath}`);
			}
			return Promise.reject("rm -rf not implemented");
		case "http://ns.nuke24.net/SynthGen2100/FSAction/LinkFile":
			return await Deno.link(act.sourcePath, act.targetPath);
		case "http://ns.nuke24.net/SynthGen2100/FSAction/RenameFile":
			return await Deno.rename(act.sourcePath, act.targetPath);
		case "http://ns.nuke24.net/SynthGen2100/FSAction/RunCommand":
			return runCmdAndRequireSuccess({
				cmd: act.argv
			});
		case "http://ns.nuke24.net/SynthGen2100/FSAction/MakeFileReadOnly":
			return readonlify(act.targetPath);
		case "http://ns.nuke24.net/SynthGen2100/FSAction/AssertFileInfo":
			{
				const info = await stattish(act.targetPath);

				const mismatches : string[] = [];
				checkFileAttributeEquals(act.targetRequirements.exists, info.exists, "exists", mismatches);
				checkFileAttributeEquals(act.targetRequirements.isFile, info.isFile, "exists", mismatches);
				checkFileAttributeEquals(act.targetRequirements.isDirectory, info.isDirectory, "isDirectory", mismatches);
				checkFileAttributeEquals(act.targetRequirements.isSymlink, info.isSymlink, "isSymlink", mismatches);
				if( act.targetRequirements.minimumSizeBytes != undefined && info.size < act.targetRequirements.minimumSizeBytes ) {
					mismatches.push(`expected size(bytes) to be at least ${act.targetRequirements.minimumSizeBytes}, but was only ${info.size}`);
				}

				if( mismatches.length > 0 ) {
					return Promise.reject(new FSAssertionFailure(`Assertions on ${act.targetPath} failed: ${mismatches.join(', ')}`));
				}

				return;
			}
		default:
			return Promise.reject(`ForRealFSActionHandler#handle(${(act as FSAction).classRef}) not implemented lmao`);
		}		
	}
}

export function createHandlerFromEnv(env:EnvLike) : (act:FSAction)=>Promise<void> {
	const runner = new Runner({
		fileRemovalFunction: makeFileRemovalFunction(env),
	})
	return runner.handle.bind(runner);
}
