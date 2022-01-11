import { HashAlgorithm } from './hash.ts';
import { exists } from "https://deno.land/std@0.118.0/fs/mod.ts"
import { toUint8Array } from './_util/bufutil.ts';
import { generateTempPath, splitPath } from './_util/pathutil.ts';
import Datastore1 from 'SGP0019PACKAGES/tdtypes@0.1/Datastore1.ts';
import { URI, FilePath, Slug } from 'SGP0019PACKAGES/tdtypes@0.1/synx.ts';
import { BlobLike1, ALLOW_BUFFER_REUSE } from 'SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts';
import { FSAction } from 'SGP0019PACKAGES/fsaction@0.1/actions.ts';
import FSActionRunner from 'SGP0019PACKAGES/fsaction@0.1/Runner.ts';
import FileBlobLike from './FileBlobLike.ts';


export const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");

type SectorName = Slug;

export interface FetchOptions {
	repoDir: FilePath,
}

export interface StoreOptions {
	repoDir: FilePath,
	/**
	 * If link == true, and blob.filePath != undefined, store(blob)
	 * will try to hardlink blob to the destination
	 */
	repoName?: string,
	link?: boolean,
	sector: SectorName,
	hashAlgorithm: HashAlgorithm,
}

export interface StoreInfo {
	file: FilePath,
	urn: URI,
}

export async function findFile(urn:URI, opts:StoreOptions) : Promise<FilePath|undefined> {
	const hash = opts.hashAlgorithm.decodeUrn(urn);
	const psp = opts.hashAlgorithm.getPostSectorPath(hash);
	const sectors = Deno.readDir(opts.repoDir + "/data");
	for await( const sector of sectors ) {
		const file = opts.repoDir + "/data/" + sector.name + "/" + psp;
		if( await exists(file) ) return file;
	}
	return undefined;
}

function validateSector(sector:string) {
	if( /^[a-zA-Z0-9\.\+\-_\^]+$/.exec(sector) ) return;

	throw new Error(`Bad sector name: "${sector}"`);
}

const fsActionRunner = new FSActionRunner();

export async function store(blob:BlobLike1, opts:StoreOptions) : Promise<StoreInfo> {
	validateSector(opts.sector);

	// TODO: If blob is a file, and opts.link, different approach!

	const sectorPath = opts.repoDir+"/data/"+opts.sector;
	const tempPath = generateTempPath(sectorPath, "incoming-blob");
	
	await Deno.mkdir(sectorPath, {recursive: true});

	const hasher = opts.hashAlgorithm.createHasher();

	const writer = await Deno.open(tempPath, {createNew:true, write:true});
	try {
		for await( const chunk of blob.getChunkIterable(ALLOW_BUFFER_REUSE) ) {
			hasher.update(chunk);
			await writer.write(chunk);
		}
	} finally {
		writer.close();
	}
	
	const dig = toUint8Array(hasher.digest());
	const psp = opts.hashAlgorithm.getPostSectorPath(dig);
	const urn = opts.hashAlgorithm.getUrn(dig);
	const destPath = sectorPath+"/"+psp;
	const {dir: destDir} = splitPath(destPath);

	const storageStrategies : FSAction[] = [
		{
			classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/SerialFSAction",
			components: [
				{
					classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/AssertFileInfo",
					targetPath: destPath,
					targetRequirements: {
						isFile: true,
					}
				},
				{
					classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/RemoveFile",
					targetPath: tempPath,
				},
			]
		},
		{
			classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/SerialFSAction",
			components: [
				{
					classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/MakeDirectory",
					targetPath: destDir,
				},
				{
					classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/RenameFile",
					sourcePath: tempPath,
					targetPath: destPath,
				},
				{
					classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/MakeFileReadOnly",
					targetPath: destPath,
				}
			]
		},
	];
	const storageAction:FSAction = {
		classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/FallbackFSAction",
		goalDescription: `store ${destPath}`,
		alternatives: storageStrategies,
	}
	await fsActionRunner.handle(storageAction);
	
	return { file: destPath, urn };
}

export class FSDatastore implements Datastore1 {
	protected name:string;
	constructor(protected params:StoreOptions) {
		this.name = params.repoName ?? params.repoDir;
	}
	
	public async fetch(uri:URI) : Promise<BlobLike1> {
		const file = await findFile(uri, this.params);
		if( file == undefined ) {
			const error = new Error(`${uri} not found in ${this.name}`);
			error.name = "NotFound";
			return Promise.reject(error);
		}
		return new FileBlobLike(file);
	}
	
	public store(blob:BlobLike1) : Promise<URI> {
		return store(blob, this.params).then( res => res.urn );
	}
}
