import BlobLike1 from "SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts";
import Archive, { ArchiveStreamItem } from './Archive.ts';
import * as tef from 'https://deno.land/x/tef@0.3.3/tef.ts';

async function* toAsyncIteratable2<T>(iter:AsyncIterable<T>|Iterable<T>) : AsyncIterable<T> {
	for( const item of iter as Iterable<T> ) yield item;
}

function toAsyncIteratable<T>(iter:AsyncIterable<T>|Iterable<T>) : AsyncIterable<T> {
	if( (iter as AsyncIterable<T>)[Symbol.asyncIterator] ) {
		return iter as AsyncIterable<T>;
	} else {
		return toAsyncIteratable2(iter as Iterable<T>);
	}
}

function trimLeadingSlashes(path:string) {
	const m = /^\/+(.*)/.exec(path);
	return m ? m[1] : path;
}

const DEBUGGING = false;

export default class TEFArchive implements Archive {
	constructor(protected tefBlob:BlobLike1, protected prefix:string) {
	}

	async * stream(buffer?:Uint8Array) : AsyncIterable<ArchiveStreamItem> {
		const tefPieceIterable = tef.parseTefPieces(toAsyncIteratable(this.tefBlob.getChunkIterable(buffer)));
		let currentFile : {
			name: string,
			bytesCopied: number,
		}|undefined = undefined;
		function closeOutFile() {
			if( currentFile ) {
				if(DEBUGGING) console.log(`TEFArchive#stream(): Copied ${currentFile.bytesCopied} bytes for ${currentFile.name}`);
				currentFile = undefined;
			}
		}
		for await( const piece of tefPieceIterable ) {
			if( piece.type == "new-entry" ) {
				if( piece.typeString == "file" && piece.idString.startsWith(this.prefix) ) {
					currentFile = {
						name: trimLeadingSlashes(piece.idString.substring(this.prefix.length)),
						bytesCopied: 0,
					};
					if(DEBUGGING) console.log(`TEFArchive#stream(): Opening ${currentFile.name}`);
					yield {
						type: "OpenEntry",
						name: currentFile.name,
					}
				} else {
					if(DEBUGGING) console.log(`TEFArchive#stream(): Ignoring ${piece.idString} because it does not match prefix ${this.prefix}`)
					closeOutFile();
				}
			} else if( piece.type == "content-chunk" && currentFile != undefined ) {
				if(DEBUGGING) console.log(`TEFArchive#stream(): A ${piece.data.byteLength}-byte content chunk!`);
				currentFile.bytesCopied += piece.data.byteLength;
				yield {
					type: "EntryData",
					data: piece.data,
				}
			} else {
				if(DEBUGGING) console.log(`TEFArchive#stream(): Some other TEF piece:`, piece);
			}
		}
		closeOutFile();
	}
}
