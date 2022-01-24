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

export default class TEFArchive implements Archive {
	constructor(protected tefBlob:BlobLike1, protected prefix:string) {
	}

   async * stream(buffer?:Uint8Array) : AsyncIterable<ArchiveStreamItem> {
      const tefPieceIterable = tef.parseTefPieces(toAsyncIteratable(this.tefBlob.getChunkIterable(buffer)));
      let currentFile : string|undefined = undefined;
      for await( const piece of tefPieceIterable ) {
         if( piece.type == "new-entry" ) {
            if( piece.typeString == "file" && piece.idString.startsWith(this.prefix) ) {
               currentFile = trimLeadingSlashes(piece.idString.substring(this.prefix.length));
               yield {
                  type: "OpenEntry",
                  name: currentFile,
               }
            } else {
               currentFile = undefined;
            }
         } else if( piece.type == "content-chunk" && currentFile ) {
            yield {
               type: "EntryData",
               data: piece.data,
            }
         }
      }
   }
}
