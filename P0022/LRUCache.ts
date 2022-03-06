export interface CacheEntry {
	lastAccessed: number;
}

export class LRUCache<K,E extends CacheEntry> {
	#entries : Map<K,E> = new Map();
	#counter = 0;
	#newEntryFunction : (k:K)=>Omit<E, "lastAccessed">;
	constructor(ne:(k:K)=>Omit<E, "lastAccessed">) {
		this.#newEntryFunction = ne;
	}
	get(k:K) : E {
		const entry : E|undefined = this.#entries.get(k);
		if( entry != undefined ) {
			entry.lastAccessed = this.#counter++;
			return entry;
		} else {
			const newEntry = this.#newEntryFunction(k) as E;
			newEntry.lastAccessed = this.#counter++;
			this.#entries.set(k, newEntry);
			return newEntry;
		}
	}
}

export default LRUCache;
