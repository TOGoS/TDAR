import { HashAlgorithm } from './hash.ts';
import { exists } from "https://deno.land/std@0.118.0/fs/mod.ts"
import { toUint8Array } from './_util/bufutil.ts';
import { splitPath, generateTempPath } from './_util/pathutil.ts';

export const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");

type URI = string & {
	[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/URI"
}
type FSPath = string & {
	[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/FilePath"
}
type SectorName = string & {
	[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/Name"
}

export interface FetchOptions {
	repoDir: FSPath,
}

export interface StoreOptions {
	repoDir: FSPath,
	sector: SectorName,
	hashAlgorithm: HashAlgorithm,
}

export interface StoreInfo {
	file: FSPath,
	urn: URI,
}

export async function findFile(urn:URI, opts:StoreOptions) : Promise<FSPath> {
	const hash = opts.hashAlgorithm.decodeUrn(urn);
	const psp = opts.hashAlgorithm.getPostSectorPath(hash);
	const sectors = Deno.readDir(opts.repoDir + "/data");
	for await( const sector of sectors ) {
		const file = opts.repoDir + "/data/" + sector + "/" + psp;
		if( await exists(file) ) return file;
	}
	throw new Deno.errors.NotFound(`Could not find ${urn} in ${opts.repoDir}`);
}

function validateSector(sector:string) {
	if( /^[a-zA-Z0-9\.\+\-_\^]+$/.exec(sector) ) return;

	throw new Error(`Bad sector name: "${sector}"`);
}

export async function store(blob:Blob, opts:StoreOptions) : Promise<StoreInfo> {
	validateSector(opts.sector);
	const hasher = opts.hashAlgorithm.createHasher();
	const arrbuf = await blob.arrayBuffer();
	hasher.update(arrbuf);
	const dig = toUint8Array(hasher.digest());
	const psp = opts.hashAlgorithm.getPostSectorPath(dig);
	const urn = opts.hashAlgorithm.getUrn(dig);
	const destPath = opts.repoDir+"/data/"+opts.sector+"/"+psp;
	if( !await exists(destPath) ) {
		// TODO: If it exists in another sector, link it over.
		const dawf = splitPath(destPath);
		await Deno.mkdir(dawf.dir, {
			recursive: true
		});
		const tempPath = generateTempPath(dawf.dir, dawf.name);
		await Deno.writeFile(tempPath, new Uint8Array(arrbuf));
		await Deno.rename(tempPath, destPath);
	}
	return { file: destPath, urn };
}
