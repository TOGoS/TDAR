import { createHash, Hasher } from 'https://deno.land/std@0.118.0/hash/mod.ts';
import * as base32 from './base32.ts';

type PostSectorPath = string;

export interface HashAlgorithm {
	createHasher() : Hasher;
	getPostSectorPath(hash:Hash) : PostSectorPath;
	getUrn(hash:Hash) : string;
	decodeUrn(urn:string) : Uint8Array;
}

type Hash = ArrayBuffer;

class UnrecognizedScheme extends Error { }

export const SHA1_ALGORITHM : HashAlgorithm = {
	createHasher() : Hasher {
		return createHash("sha1");
	},
	getPostSectorPath(data:Hash) {
		const b32 = base32.encode(data);
		return b32.substr(0,2) + "/" + b32;
	},
	getUrn(data:Hash) {
		return "urn:sha1:" + base32.encode(data);
	},
	decodeUrn(urn:string) : Uint8Array {
		const m = /urn:(?:sha1|bitprint):([a-zA-Z2-7])/.exec(urn);
		if( m == undefined || m.groups == undefined ) throw new UnrecognizedScheme(`Can't decode '${urn}' as SHA-1 URN`);
		return base32.decode(m.groups[1]);
	}
};
