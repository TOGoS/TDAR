import { MergeUtil, calculateCommitState } from './mergeutil.ts';
import { Commit } from './Commit.ts';

import Datastore1 from 'SGP0019PACKAGES/tdtypes@0.1/Datastore1.ts';

type ObjectInfo<T, TID> = {
	id: TID;
	serializedValue: Uint8Array,
	value: T;
};

interface ObjectStore<T, TID> {
	fetch(id:TID) : Promise<T>;
	/** Get the identified thing, if immediately available.  Otherwise returns undefined. */
	get(id:TID) : T|undefined;
	store(item:T) : Promise<TID>;
	/** Just like store, but returns ID immediately instead of returning a promise */
	add?(item:T) : TID;
	/** Just like store, but return ObjectInfo instead of just the ID */
	storeReturningInfo(item:T) : Promise<ObjectInfo<T,TID>>;
	addReturningInfo?(item:T) : TID;
}

type CommitInit<S,U,CID> = {
	level: number,
	parentIds: CID[],
	subParentIds?: CID[],
	update?: U, // Equivalent to subParentIds, if both present
	state?: S, // Equivalent to merged parents + update, if there is an update (or subparents)
};

interface CommitCreator<S,U,C,CID> {
	createCommit(commitInit:CommitInit<S,U,CID>) : C;
}

type AsyncUpdateFunction<S,U> = (s:S, u:U) => Promise<S>;

interface BlobbyCommitManagerParams<S,U,C,CID> {
	defaultState : S,
	commitStore : ObjectStore<C,CID>;
	commitCreator : CommitCreator<S,U,C,CID>;
	/** Turn zero or more updates into a single update */
	updateMerger : (updates:AsyncIterable<U>) => Promise<U>;
	updateFunction : AsyncUpdateFunction<S,U>;
}

interface CacheEntry {
	lastAccessed: number;
}
class LRUCache<K,E extends CacheEntry> {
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

/** Cached or Calculated Cache Entry */
interface CCCE<V> extends CacheEntry {
	// Promise that resolves to the thing if easy to calculate, otherwise undefined.
	// Should be replaced by the value of statePromise if/when statePromise resolves!
	cachedValuePromise: Promise<V|undefined>;
	// Promise that seriously resolves to the thing, even if it must be calculated
	valuePromise?: Promise<V>;
}

/**
 * Simple cache for stuff.
 * Abstracts away the actual commit objects / serialization to provide MergeUtil functions.
 */
class BlobbyCommitManager<S, U, C extends Commit<S,U,CID>, CID>
implements
	MergeUtil<S, U, CID>,
	CommitCreator<S, U, Promise<CID>, CID>
{
	readonly defaultState : S;
	#commitStore : ObjectStore<C,CID>;
	#commitCreator : CommitCreator<S,U,C,CID>;
	#updateFunction : AsyncUpdateFunction<S,U>;
	#commitStateCache : LRUCache<CID, CCCE<S>> = new LRUCache((cid) => {
		return {
			cachedValuePromise: this.#commitStore.fetch(cid).then(c => c.state)
		}
	});
	/** Incremented for every cache hit */
	constructor(params:BlobbyCommitManagerParams<S,U,C,CID>) {
		this.defaultState = params.defaultState;
		this.#commitStore = params.commitStore;
		this.#commitCreator = params.commitCreator;
		this.#updateFunction = params.updateFunction;
	}
	
	createCommit(p:CommitInit<S,U,CID>) : Promise<CID> {
		return this.#commitStore.store(this.#commitCreator.createCommit(p));
	}

	applyUpdateAsync(s:S, u:U) : Promise<S> {
		return this.#updateFunction(s,u);
	}

	fetchCachedCommitState(cid:CID) : Promise<S|undefined> {
		return this.#commitStateCache.get(cid).cachedValuePromise;
	}

	fetchCommitState(cid:CID) : Promise<S> {
		const cacheEntry = this.#commitStateCache.get(cid);
		if( cacheEntry.valuePromise ) return cacheEntry.valuePromise;

		const calculatedValuePromise = cacheEntry.cachedValuePromise.then( s => s ??
			calculateCommitState<S,U,CID>(cid, this).then( s => {
				cacheEntry.cachedValuePromise = calculatedValuePromise;
				return s;
			})
		);
		cacheEntry.valuePromise = calculatedValuePromise;
		return calculatedValuePromise; 
	}

	fetchCommitParentIds(cid:CID) : Promise<CID[]> {
		return this.#commitStore.fetch(cid).then(c => c.parentIds);
	}

	fetchCommitUpdate(cid:CID) : Promise<U> {
		// Oh no, might need to calculate updates!
		return this.#commitStore.fetch(cid).then(c => {
			if( c.update != undefined ) return c.update;
			
			// Something somethjing updateMerger
			throw new Error("Calculating updates not yet implemented");
		});
	}
}

Deno.test("Does it compile", () => {
	// Oh yeah we're good
});
