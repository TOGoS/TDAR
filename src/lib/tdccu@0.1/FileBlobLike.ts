import { FilePath } from 'SGP0019PACKAGES/tdtypes@0.1/synx.ts';
import BlobLike1 from 'SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts';

export class FileBlobLike implements BlobLike1 {
	#filePath : FilePath;
	#fileSystemId : string|undefined;

	constructor(filePath:FilePath, fsId?:string) {
		this.#filePath = filePath;
		this.#fileSystemId = fsId;
	}

	public get filePath() { return this.#filePath; }
	public get fileSystemId() { return this.#fileSystemId; }

	public getChunkIterable(buffer?:Uint8Array) : AsyncIterable<Uint8Array> {
		const filePath = this.#filePath;
		return {
			[Symbol.asyncIterator]: async function*() {
				const bufferReuseAllowed = buffer != undefined;
				if( buffer == undefined || buffer.length == 0 ) {
					buffer = new Uint8Array(65536);
				}

				const reader = await Deno.open(filePath, {read:true});
				try {
					let readCount : number|null;
					while( (readCount = await reader.read(buffer)) != null ) {
						yield( bufferReuseAllowed ? buffer.subarray(0, readCount) : buffer.slice(0, readCount) );
					}
				} finally {
					reader.close();
				}
			}
		}
	}
}

export default FileBlobLike;
