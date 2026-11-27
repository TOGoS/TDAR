import { BlobLike1 } from 'SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts';
import Datastore1 from 'SGP0019PACKAGES/tdtypes@0.1/Datastore1.ts';
import { URI } from 'SGP0019PACKAGES/tdtypes@0.1/synx.ts';
import { HashAlgorithm, SHA1_ALGORITHM } from './hash.ts';

export interface MemoryDatastoreParameters {
	hashAlgorithm? : HashAlgorithm;
	name? : string;
}

export class MemoryDatastore implements Datastore1 {
	protected blobs : Map<string,BlobLike1> = new Map();
	protected hashAlgorithm : HashAlgorithm = SHA1_ALGORITHM; // bitprint URNs are 85 chars
	public name;

	constructor(opts:MemoryDatastoreParameters={}) {
		this.hashAlgorithm = opts.hashAlgorithm ?? SHA1_ALGORITHM;
		this.name = opts.name ?? "MemoryDatastore";
	}
	
	public async store(b:BlobLike1) : Promise<URI> {
		const hasher = this.hashAlgorithm.createHasher();
		for await( const chunk of b.getChunkIterable() ) {
			hasher.update(chunk);
		}
		const hash = hasher.digest();
		const urn = this.hashAlgorithm.getUrn(new Uint8Array(hash));
		if( !this.blobs.has(urn) ) this.blobs.set(urn, b);
		return urn;
	}
	public fetch(uri:URI) : Promise<BlobLike1> {
		const b = this.blobs.get(uri);
		if( b == undefined ) {
			const err = new Error(`${uri} not found in ${this.name}`);
			err.name = "NotFound";
			return Promise.reject(err);
		}
		return Promise.resolve(b);
	}
}

export default MemoryDatastore;