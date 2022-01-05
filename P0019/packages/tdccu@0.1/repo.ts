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

export async function findFile(urn:URI, opts:StoreOptions) : Promise<FSPath|undefined> {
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

export async function store(blob:Blob, opts:StoreOptions) : Promise<StoreInfo> {
	validateSector(opts.sector);
	const hasher = opts.hashAlgorithm.createHasher();
	const arrbuf = await blob.arrayBuffer();
	hasher.update(arrbuf);
	const dig = toUint8Array(hasher.digest());
	const psp = opts.hashAlgorithm.getPostSectorPath(dig);
	const urn = opts.hashAlgorithm.getUrn(dig);
	const destPath = opts.repoDir+"/data/"+opts.sector+"/"+psp;
	let storeMethod = await exists(destPath) ? 'being found to already exist' : undefined;
	if( !storeMethod ) {
		const dawf = splitPath(destPath);
		await Deno.mkdir(dawf.dir, {recursive: true});

		const inAnySector = await findFile(urn, opts);
		if( inAnySector != undefined ) {
			try {
				await Deno.link(inAnySector, destPath);
				// Well, link might not work.  Maybe the different sectors
				// are symlinks to different filesystems.
				// Maybe this is out of scope of 'store'.
				storeMethod = `being linked from ${inAnySector}`;
			} catch( _e ) {
				// It's fine.
			}
		}

		if( !storeMethod ) {
			const tempPath = generateTempPath(dawf.dir, dawf.name);
			await Deno.writeFile(tempPath, new Uint8Array(arrbuf));
			await Deno.rename(tempPath, destPath);
			storeMethod = "being freshly written";
		}

		if( !await exists(destPath) ) {
			throw new Error(`${destPath} was expected to exist after ${storeMethod}, but doesn't seem to exist!`);
		}
	}
	return { file: destPath, urn };
}
