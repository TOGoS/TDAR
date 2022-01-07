import BlobLike1 from './BlobLike1.ts';
import { URI } from './synx.ts';

export default interface Datastore1 {
	fetch(uri:URI) : Promise<BlobLike1>;
	store(blob:BlobLike1) : Promise<URI>;
}
