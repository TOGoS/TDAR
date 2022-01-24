import { FilePath } from './synx.ts';

export const ALLOW_BUFFER_REUSE = new Uint8Array(0);
Object.freeze(ALLOW_BUFFER_REUSE);

export interface BlobLike1 {
	/** If this blob is backed by a file, filePath is the path to it */
	filePath? : FilePath;
	/**
	 * If this blob is backed by a file,
	 * fileSystemId may contain some unique identifier of the filesystem.
	 */
	fileSystemId?: string;
	/**
	 * Return an [async] iteratable that wil provide the blob's chunks.
	 * 
	 * 3 modes of operation regarding re-use of buffers:
	 * - default (buffer = undefined) :: each chunk is a unique, immutable Uint8Array
	 * - zero-length buffer provided :: iterator may re-use a buffer, but not the one provided
	 * - non-zero-length buffer provided :: iterator may re-use a buffer, and it may be the one provided
	 * 
	 * @param {Uint8Array} [buffer] a buffer into which chunk data MAY be stored.
	 *   If undefined, each Uint8Array from the resulting iterator should be unique and immutable.
	 *   If a buffer is provided, chunks may re-use the same buffer, which MAY
	 *   be the one provided.  If the provided buffer is of length zero,
	 *   (e.g. if ALLOW_BUFFER_REUSE is passed in) then that buffer cannot be used for non-empty
	 *   chunks, and the iterator must provide its own (either unique per chunk).
	 */
	getChunkIterable(buffer?:Uint8Array) : Iterable<Uint8Array>|AsyncIterable<Uint8Array>;
}

export class ChunkListBlobLike1 implements BlobLike1 {
	public constructor(protected chunkList:Uint8Array[]) {}

	public getChunkIterable() {
		return this.chunkList;
	}
}

export class BlobBlobLike1 implements BlobLike1 {
	public constructor(protected blob:Blob) {}

	public getChunkIterable(_buffer?:ArrayBuffer) : AsyncIterable<Uint8Array> {
		return this.blob.stream();
	}
}

export class ConcatenatedBlobLike1 implements BlobLike1 {
	constructor(protected components : Iterable<BlobLike1>|AsyncIterable<BlobLike1>) {}

	public getChunkIterable() : AsyncIterable<Uint8Array> {
		const components = this.components;
		return {
			[Symbol.asyncIterator]: async function*(buffer?:Uint8Array) {
				for await( const component of components ) {
					for await( const chunk of component.getChunkIterable(buffer) ) {
						yield chunk;
					}
				}
			}
		}
	}
}

export function isBlobLike1(blob:BlobLike1|unknown) : blob is BlobBlobLike1 {
	if( typeof(blob) != 'object' ) return false;
	if( typeof((blob as Record<string,unknown>).getChunkIterable) == 'function' ) return true;
	return false;
}

async function copy<X>(source:Iterable<X>|AsyncIterable<X>, dest:WritableStreamDefaultWriter<X>) : Promise<void> {
	try {
		for await( const item of source ) {
			dest.write(item);
		}
	} finally {
		dest.close();
	}
}

export function toReadableStream(blob:BlobLike1) : ReadableStream<Uint8Array> {
	const ts = new TransformStream<Uint8Array>()
	const writer = ts.writable.getWriter();
	copy<Uint8Array>(blob.getChunkIterable(), writer); // Promise leak?
	return ts.readable;
}

export function join(blobs:Iterable<BlobLike1>|AsyncIterable<BlobLike1>) : BlobLike1 {
	return new ConcatenatedBlobLike1(blobs);
}

export function from(o:string|ArrayBuffer|Uint8Array|Blob|BlobLike1) {
	if( isBlobLike1(o) ) {
		return o;
	}
	
	if( typeof(o) == 'string' ) {
		o = new TextEncoder().encode(o)
	} else if( o instanceof ArrayBuffer ) {
		o = new Uint8Array(o);
	}

	if( o instanceof Uint8Array ) {
		return new ChunkListBlobLike1([o]);
	} else if( o instanceof Blob ) {
		return new BlobBlobLike1(o);
	}

	throw new Error("Don't know how to create BlobLike from(...)");
}

export default BlobLike1;
