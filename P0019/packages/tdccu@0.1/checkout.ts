import Datastore1 from 'SGP0019PACKAGES/tdtypes@0.1/Datastore1.ts';
import { FilePath } from 'SGP0019PACKAGES/tdtypes@0.1/synx.ts';
import { ALLOW_BUFFER_REUSE, from as blobLikeFrom } from 'SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts';
import {
	DataInterpretationExpression,
	LiteralStringExpression, VariableExpression,
	isFileExpression,
	expressionToFilePath,
} from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';
import { FSAction, BlobLike1 } from 'SGP0019PACKAGES/fsaction@0.1/actions.ts';
import { createHandlerFromEnv } from 'SGP0019PACKAGES/fsaction@0.1/Runner.ts';
import { CopyishMethod, copyishActionForBlob } from 'SGP0019PACKAGES/fsaction@0.1/copyish.ts';
import Archive from './_util/Archive.ts';
import TEFArchive from './_util/TEFArchive.ts';
import { splitPath } from './_util/pathutil.ts';
import FileBlobLike from './FileBlobLike.ts';

type Writer = Deno.Writer;
type Closer = Deno.Closer;
type Reader = Deno.Reader;

interface EnvLike {
	get(key: string): string | undefined;
}

//// FS stuff.  If it survives I may extract it.

interface Transaction extends Deno.Closer {
	commit() : Promise<void>;
	// Closing without committing first = aborting
}

interface PutOptions {
	copyishMethodAlternatives: CopyishMethod[],
}

export interface FileSystem {
	beginTransaction() : FileSystem&Transaction;
	
	id : string;
	
	put(path:string, blob:BlobLike1, putOptions:PutOptions) : Promise<void>;
	openRead(path:string) : Promise<Reader&Closer>;
	/**
	 * Open a new file for writing.
	 * Must always create a new file,
	 * not truncate an existing one.
	 */
	openWrite(path:string) : Promise<Writer&Closer>;
}

function newAnyonymousFileSystemId() {
	return "anonymous-filesystem-"+Math.random();
}

interface AFileSystemInit {
	id?: string;
	name?: string;
	fsActionRunner: (act:FSAction) => Promise<void>;
	readOpener?: (path:FilePath) => Promise<Reader&Closer>;
	writeOpener?: (path:FilePath) => Promise<Writer&Closer>;
}
export class AFileSystem implements FileSystem {
	#id: string;
	#name: string;
	#fsActionRunner: (act:FSAction) => Promise<void>;
	#readOpener: (path:FilePath) => Promise<Reader&Closer>;
	#writeOpener: (path:FilePath) => Promise<Writer&Closer>;

	constructor(params:AFileSystemInit) {
		this.#id = params.id ?? newAnyonymousFileSystemId();
		this.#name = params.name ?? this.#id;
		this.#fsActionRunner = params.fsActionRunner;
		this.#readOpener = params.readOpener ?? (() => Promise.reject(`No read opener configured for ${this.#name}`));
		this.#writeOpener = params.writeOpener ?? (() => Promise.reject(`No write opener configured for ${this.#name}`));
	}

	get id() { return this.#id; }

	beginTransaction() : FileSystem&Transaction {
		// Could do it all in terms of temp files, a list of actions, and then run when all goes well?
		throw new Error("AFileSystem#beginTransaction not [yet] supported");
	}
	
	put(path:string, blob:BlobLike1, putOptions:PutOptions) : Promise<void> {
		const act = copyishActionForBlob(blob, path, {
			removeExisting: true,
			destFileSystemId: this.#id,
			copyishMethodAlternatives: putOptions.copyishMethodAlternatives,
		});
		return this.#fsActionRunner(act);
	}
	openRead(path:string) : Promise<Reader&Closer> {
		return this.#readOpener(path);
	}
	openWrite(path:string) : Promise<Writer&Closer> {
		const {dir, name: _name} = splitPath(path, undefined);
		const fsax : FSAction[] = [];
		if(dir != undefined) {
			fsax.push({
				classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/MakeDirectory",
				targetPath: dir
			});
		}
		fsax.push({
			classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/RemoveFile",
			targetPath: path
		});
		return this.#fsActionRunner({
			classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/SerialFSAction",
			components: fsax
		}).then( () => {
			return this.#writeOpener(path);
		});
	}
}

export type CheckoutableExpression =
	LiteralStringExpression|VariableExpression|
	DataInterpretationExpression<VariableExpression>;

interface CheckouterInit {
	name?: string;
	datastore?: Datastore1;
	datastorePromise?: Promise<Datastore1>;
}

const DEBUGGING = false;

async function extractArchive(archive:Archive, destFs:FileSystem, destPath:string, destDelimiter='/') {
	let currentWriter : Writer&Closer|undefined;
	if(DEBUGGING) console.log("checkout.ts#extractArchive(): Starting...")
	function closeWriter() {
		if( currentWriter ) {
			currentWriter.close();
			currentWriter = undefined;
		}
	}

	try {
		for await( const archiveChunk of archive.stream(ALLOW_BUFFER_REUSE) ) {
			if( archiveChunk.type == "OpenEntry" ) {
				closeWriter();
				const destFilename = archiveChunk.name == '' ? destPath : destPath+destDelimiter+archiveChunk.name;
				currentWriter = await destFs.openWrite(destFilename);
				if(DEBUGGING) console.log(`checkout.ts#extractArchive(): opened ${destFilename}`);
			} else if( archiveChunk.type == "EntryData" ) {
				if( currentWriter == undefined ) {
					throw new Error(`Bug: Got an EntryData chunk from archive, but no current writer`);
				}
				await currentWriter.write(archiveChunk.data);
			}
		}
	} finally {
		closeWriter();
	}
	if(DEBUGGING) console.log("checkout.ts#extractArchive(): Done")
}

export class Checkouter {
	protected name;
	protected datastorePromise: Promise<Datastore1>;

	constructor(params:CheckouterInit) {
		this.name = params.name ?? "anonymous checkouter";
		this.datastorePromise =
			params.datastore ? Promise.resolve(params.datastore) :
			params.datastorePromise ? params.datastorePromise :
			Promise.reject(`No datastore configured on ${this.name}`);
		this.datastorePromise.catch(()=>{});
	}

	getBlob(expr:CheckoutableExpression) : Promise<BlobLike1> {
		const resolved = expr;
		if( resolved.classRef == "http://ns.nuke24.net/TOGVM/Expression/LiteralString" ) {
			return Promise.resolve(blobLikeFrom(resolved.literalValue));
		} else if( isFileExpression(expr) ) {
			let filePath : FilePath|undefined;
			if( (filePath = expressionToFilePath(expr)) !== undefined ) {
				return Promise.resolve(new FileBlobLike(filePath));
			}
		} else if( resolved.classRef == "http://ns.nuke24.net/TOGVM/Expression/Variable" ) {
			return this.datastorePromise.then(ds => ds.fetch(resolved.variableName));
		}

		throw new Error(`Don't know how to get blob from expression: ${JSON.stringify(resolved)}`);
	}

	protected decodeFsObject(expr:DataInterpretationExpression<CheckoutableExpression>) : Promise<Archive> {
		if(	expr.datatypeRef == "http://ns.nuke24.net/TOGVM/Datatypes/TEFArchive" ) {
			return this.getBlob(expr.dataExpression).then(blob => new TEFArchive(blob, expr.fragmentId));
		} else {
			return Promise.reject(`Unknown subject encoding: ${expr.datatypeRef}`);
		}
	}

	public async checkoutFsObject(expr:CheckoutableExpression, destFs:FileSystem, destPath:FilePath, destPathDelimiter='/', putOptions:PutOptions) {
		if( expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/DataInterpretation" ) {
			const obj = await this.decodeFsObject(expr);
			await extractArchive(obj, destFs, destPath, destPathDelimiter);
			return;
		}

		// TODO: could be a directory in some other format,
		// or a file path which would refer to a source filesystem
		
		await destFs.put(destPath, await this.getBlob(expr), putOptions);
	}
}

const HOST_FILESYSTEM_ID = newAnyonymousFileSystemId();

export function getHostFileSystem(env:EnvLike) {
	const fsActionRunner = createHandlerFromEnv(env);
	return new AFileSystem({
		id: HOST_FILESYSTEM_ID,
		fsActionRunner,
		name: HOST_FILESYSTEM_ID,
		readOpener: (path:FilePath) => Deno.open(path, {read:true}),
		writeOpener: (path:FilePath) => Deno.open(path, {write:true, createNew:true}),
	});
}
