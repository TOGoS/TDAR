import StoredObjectInfo from './StoredObjectInfo.ts';
import { ObjectStore } from './ObjectStore.ts';
import Datastore1 from 'SGP0019PACKAGES/tdtypes@0.1/Datastore1.ts'
import { URI } from 'SGP0019PACKAGES/tdtypes@0.1/synx.ts'
import { from as blobLikeFrom, toUint8ArrayAsync } from 'SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts'

function identity<T>(v:T) {
	return v;
}

//// Value codec stuff

export interface ValueCodec<V, ENCODED> {
	encode(value:V) : ENCODED;
	decode(data:ENCODED) : V;
}

/** 'JavaScript Object' - any JSON encodable/decodable object */
//export type JSO = null|number|string|{[k:string]: JSO}|JSO[];
// I really want only plain objects, and 'any' lets other stuff in, but oh well.
// deno-lint-ignore no-explicit-any
export type JSO = any;

export const JSON_CODEC : ValueCodec<JSO, string> = {
	encode: JSON.stringify,
	decode: JSON.parse,
};
export const PRETTY_JSON_CODEC : ValueCodec<JSO, string> = {
	encode: (item) => JSON.stringify(item, undefined, "\t"),
	decode: JSON.parse,
};
export const ENSURE_TRAILING_EOL_CODEC : ValueCodec<string, string> = {
	encode: (item) => (item.length > 0 && !item.endsWith("\n")) ? item + "\n" : item,
	decode: identity,
};
const te = new TextEncoder;
const td = new TextDecoder;
export const UTF8_CODEC : ValueCodec<string, Uint8Array> = {
	encode: te.encode.bind(te),
	decode: td.decode.bind(td),
};

export function validatingEncoder<V extends E, E>(validator:(e:E) => e is V, vTypeName:string) : ValueCodec<V, E> {
	return {
		decode(data:E) : V {
			if( validator(data) ) return data;
			throw new Error(`value does not appear to be a ${vTypeName}`);
		},
		encode: identity,
	}
}

function composeCodec<V,I,E>(c0:ValueCodec<V,I>, c1:ValueCodec<I,E>) : ValueCodec<V,E> {
	return {
		encode: (v) => c1.encode(c0.encode(v)),
		decode: (e) => c0.decode(c1.decode(e)),
	}
}

export const STANDARD_JSON_PACKET_CODEC = composeCodec(JSON_CODEC, UTF8_CODEC);
export const STANDARD_JSON_FILE_CODEC   = composeCodec(composeCodec(PRETTY_JSON_CODEC, ENSURE_TRAILING_EOL_CODEC), UTF8_CODEC);

//// Identifier translation stuff

export interface IdentifierTranslator<VID, ENCODEDID> {
	valueToEncodedId(vid:VID) : ENCODEDID;
	encodedToValueId(eid:ENCODEDID) : VID;
}

export const HASHMARK_POSTFIXER : IdentifierTranslator<URI, URI> = {
	encodedToValueId: did => did + "#",
	valueToEncodedId: (vid) => {
		if( vid.endsWith('#') ) return vid.substring(0, vid.length-1);
		throw new Error(`Don't know how extract data URI from ${vid} since it doesn't end with '#'`);
	}
}

/**
 * Store an object by putting through an encoder
 * i.e. id and serializedValue returned by storeReturningInfo
 * are the same as the serialized object.
 * This is appropriate when the encoded objects are a fairly direct
 * representation of the objects being stored and therefore having the same IDs is not confusing.
 * e.g. an Frobulator object being encoded as a JSON-serializable structure with the Frobulator's properties.
 * In some cases, the 'codec' might actually just be a validator.
 */
export class MassagingObjectStore<T, E, TID> implements ObjectStore<T, TID> {
	#objectCodec : ValueCodec<T, E>;
	#backingStore : ObjectStore<E, TID>;

	constructor(codec:ValueCodec<T, E>, backingStore:ObjectStore<E, TID>) {
		this.#objectCodec = codec;
		this.#backingStore = backingStore;
	}

	store(item:T) : Promise<TID> {
		return this.#backingStore.store(this.#objectCodec.encode(item));
	}
	
	storeReturningInfo(item:T) : Promise<StoredObjectInfo<T, TID>> {
		return this.#backingStore.storeReturningInfo(this.#objectCodec.encode(item)).then(encodedInfo => {
			return {
				id: encodedInfo.id,
				serializedValue: encodedInfo.serializedValue,
				value: item,
			}
		});
	}

	fetch(tid:TID) : Promise<T> {
		return this.#backingStore.fetch(tid).then(enc => this.#objectCodec.decode(enc));
	}
	fetchInfo(tid:TID) : Promise<StoredObjectInfo<T,TID>> {
		return this.#backingStore.fetchInfo(tid).then( info => {
			return {
				id: tid,
				serializedValue: info.serializedValue,
				value: this.#objectCodec.decode(info.value),
			}
		});
	}
}

export class SerializingObjectStore<T, TID> implements ObjectStore<T, TID> {
	#objectCodec : ValueCodec<T, Uint8Array>;
	#identifierTranslator : IdentifierTranslator<TID, URI>;
	#datastore : Datastore1;

	constructor(codec:ValueCodec<T, Uint8Array>, datastore:Datastore1, identifierTranslator:IdentifierTranslator<TID, URI>) {
		this.#objectCodec = codec;
		this.#identifierTranslator = identifierTranslator;
		this.#datastore = datastore;
	}

	async store(item:T) : Promise<TID> {
		const encoded = this.#objectCodec.encode(item);
		const encodedId = await this.#datastore.store(blobLikeFrom(encoded))
		return this.#identifierTranslator.encodedToValueId(encodedId);
	}

	async storeReturningInfo(item:T) : Promise<StoredObjectInfo<T, TID>> {
		const encoded = this.#objectCodec.encode(item);
		const encodedId = await this.#datastore.store(blobLikeFrom(encoded))
		const tid = this.#identifierTranslator.encodedToValueId(encodedId);
		return {
			id: tid,
			serializedValue: encoded,
			value: item,
		}
	}

	async fetch(tid:TID) : Promise<T> {
		const encodedValueId = this.#identifierTranslator.valueToEncodedId(tid);
		const data = await this.#datastore.fetch(encodedValueId);
		return this.#objectCodec.decode(await toUint8ArrayAsync(data));
	}

	async fetchInfo(tid:TID) : Promise<StoredObjectInfo<T, TID>> {
		const encodedValueId = this.#identifierTranslator.valueToEncodedId(tid);
		const data = await this.#datastore.fetch(encodedValueId);
		const serializedValue = await toUint8ArrayAsync(data);
		return {
			id: tid,
			serializedValue,
			value: this.#objectCodec.decode(serializedValue)
		};
	}
}

export default SerializingObjectStore;
