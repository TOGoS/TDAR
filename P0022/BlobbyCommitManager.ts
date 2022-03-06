import { Commit } from './Commit.ts';
import { MergeUtil, calculateCommitState } from './mergeutil.ts';
import ObjectStore from './ObjectStore.ts';
import { CacheEntry, LRUCache } from './LRUCache.ts';
import StoredObjectInfo from './StoredObjectInfo.ts';

export type CommitInit<S,U,CID> = {
	level: number,
	parentIds: CID[],
	update?: U, // Equivalent to subParentIds, if both present
	state?: S, // Equivalent to merged parents + update, if there is an update (or subparents)
};

interface CommitCreator<S,U,CID,Result> {
	createCommit(commitInit:CommitInit<S,U,CID>) : Result;
}

export type AsyncMergeUpdateFunction<U> = (a:U, b:U) => Promise<U>;
export type AsyncUpdateFunction<S,U> = (s:S, u:U) => Promise<S>;

export interface BlobbyCommitManagerParams<S,U,C,CID> {
	defaultState : S;
	identityUpdate : U;
	commitStore : ObjectStore<C,CID>;
	commitCreator : CommitCreator<S,U,CID, Promise<C>>;
	/** Turn zero or more updates into a single update */
	updateMergeFunction : AsyncMergeUpdateFunction<U>;
	updateFunction : AsyncUpdateFunction<S,U>;
}

/** Cached or Calculated Cache Entry */
interface CCCE<V> extends CacheEntry {
	// Promise that resolves to the thing if easy to calculate, otherwise undefined.
	// Should be replaced by the value of statePromise if/when statePromise resolves!
	cachedValuePromise: Promise<V|undefined>;
	// Promise that seriously resolves to the thing, even if it must be calculated
	valuePromise?: Promise<V>;
}

export interface CommitManager<S, U, C extends Commit<S,U,CID>, CID>
extends
	MergeUtil<S, U, CID>,
	CommitCreator<S, U, CID, Promise<StoredObjectInfo<C, CID>>>
{
	fetchCommitInfo(id:CID) : Promise<StoredObjectInfo<C,CID>>;
	fetchCommitSequenceNumber(id:CID) : Promise<number>;
}

/**
 * Simple cache for stuff.
 * Abstracts away the actual commit objects / serialization to provide MergeUtil functions.
 */
export class BlobbyCommitManager<S, U, C extends Commit<S,U,CID>, CID>
	implements CommitManager<S, U, C, CID>
{
	readonly defaultState : S;
	readonly identityUpdate : U;
	#commitStore : ObjectStore<C,CID>;
	#commitCreator : CommitCreator<S,U,CID, Promise<C>>;
	#updateFunction : AsyncUpdateFunction<S,U>;
	readonly mergeUpdatesAsync : AsyncMergeUpdateFunction<U>; 
	#commitStateCache : LRUCache<CID, CCCE<S>> = new LRUCache((cid) => {
		return {
			cachedValuePromise: this.#commitStore.fetch(cid).then(c => c.state)
		}
	});
	/** Incremented for every cache hit */
	constructor(params:BlobbyCommitManagerParams<S,U,C,CID>) {
		this.defaultState = params.defaultState;
		this.identityUpdate = params.identityUpdate;
		this.#commitStore = params.commitStore;
		this.#commitCreator = params.commitCreator;
		this.#updateFunction = params.updateFunction;
		this.mergeUpdatesAsync = params.updateMergeFunction;
	}
	
	createCommit(p:CommitInit<S,U,CID>) : Promise<StoredObjectInfo<C, CID>> {
		return this.#commitCreator.createCommit(p).then(c => this.#commitStore.storeReturningInfo(c));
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

	fetchCommitSequenceNumber(cid:CID) : Promise<number> {
		return this.#commitStore.fetch(cid).then(c => c.sequenceNumber);
	}

	fetchCommitUpdate(cid:CID) : Promise<U> {
		// Oh no, might need to calculate updates!
		// Which maybe should wait until State and Update have been unified
		return this.#commitStore.fetch(cid).then(c => {
			if( c.update != undefined ) return c.update;
			
			// Something somethjing updateMerger
			throw new Error("Calculating updates not yet implemented");
		});
	}

	fetchCommitInfo(id:CID) : Promise<StoredObjectInfo<C,CID>> {
		return this.#commitStore.fetchInfo(id);
	}
}

export default BlobbyCommitManager;
