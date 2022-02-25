// Abstract CRDT that wraps another CRDT with commit-like event/state objects

import { CRDT } from './crdt-test.ts';

import { assertEquals } from 'https://deno.land/std@0.119.0/testing/asserts.ts';

export const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");

type CommitID = string & {
	[SCHEMA_SYMBOL]: "http://ns.nuke24.net/SynthGen2100/P0022/CommitID";
};

interface Commit {
	parentCommitIds: CommitID[]; // IDs of events that are causally before this one
}

interface EGTrackerState<S, U> {
	heads: {[commitId:CommitID]: S};
	/**
	 * Events that have not yet been applied for whatever reason,
	 * e.g. they reference other events that we don't yet have
	*/
	unappliedUpdates: {[commitId:CommitID]: U};
}

/**
 * Note tha this is itself a CRDT,
 * where states and updates are both commits,
 * and 'stateful' commits simply extend non-stateful ones.
 * 
 * TODO: This is wrong.  The wrapped CRDT should not care about commits at all!
 * Think about applyUpdate(state, patch) as used when merging.  The result should not include parent IDs,
 * as the job of the function at that point is just to apply the change, not track history.
 */
interface EGParams<S, U extends Commit> {
	/**
	 * Apply the given update to the state, returning a new state.
	 */
	applyUpdate(state:S, update:U) : S;
	identifyUpdate(update:U) : CommitID;
	/** If state can be trivially extracted from the update, do so */
	getState(update:U) : S|undefined;
	/** Turn a state into an update */
	toUpdate(state:S) : U;
}

function withoutKey<V>(obj:Record<string,V>, key:string) : Record<string,V> {
	if( Object.hasOwn(obj, key) ) {
		const copy = {...obj};
		delete copy[key];
		return copy;
	} else {
		return obj;
	}
}
function withoutKeys<V>(obj:Record<string,V>, subtrahend:Record<string,unknown>) : Record<string,V> {
	const copy = {...obj};
	for( const k in subtrahend ) delete copy[k];
	return copy;
}

function addResolvedHeads<S,U>(tracker: EGTrackerState<S, U>, resolved: {[commitId:CommitID]: S}) : EGTrackerState<S, U> {
	return {
		heads: {
			...tracker.heads,
			...resolved,
		},
		unappliedUpdates: withoutKeys(tracker.unappliedUpdates, resolved),
	}
}

//function setContains<T>(a:Set<T>, maybeSubset:Iterable<T>) : boolean {
//	for( const item of maybeSubset ) if( a.h)
//}

//function filterSet<T>(set:Set<T>, filter:(item:T)=>boolean) : Set<T> {
//	const newSet = new Set<T>();
//	for( const item of set ) {
//		if( filter(item) ) newSet.add(item);
//	}
//	return newSet;
//}

function findUnappliedUpdateSet<CommitID>(haystack:Iterable<CommitID>, needles:Iterable<CommitID>, getParentIds:(commitId:CommitID) => Iterable<CommitID>) : Set<CommitID> {
	const haySet = new Set<CommitID>(haystack);
	const needleSet = new Set<CommitID>();

	let newNeedles = new Set<CommitID>(needles); // Oldest generation, will be added to needleSet if not in haySet
	let newHay = new Set<CommitID>(haystack); // Oldest generation, included in haySet but parents might not be
	let continueCollectingNeedles = true; // True until newNeedles is empty, i.e. true until needleSet is done being built
	while( continueCollectingNeedles ) {
		const newNeedleParents = new Set<CommitID>();
		continueCollectingNeedles = false;
		for( const needle of newNeedles ) {
			if( !needleSet.has(needle) && !haySet.has(needle) ) {
				continueCollectingNeedles = true;
				needleSet.add(needle);
				for( const parentId of getParentIds(needle) ) {
					newNeedleParents.add(needle);
				}
				continue;
			}
		}
		newNeedles = newNeedleParents;

		const newHayParents = new Set<CommitID>();
		for( const hay of newHay ) {
			for( const parentId of getParentIds(hay) ) {
				if( !haySet.has(parentId) ) {
					newHayParents.add(parentId);
					haySet.add(parentId);
				}
			}
		}
		newHay = newHayParents;
	}
	for( const nettle of needleSet ) {
		if( haySet.has(nettle) ) needleSet.delete(nettle);
	}
	return needleSet;
}

function buildUnappliedUpdateList<CommitID>(needles:Iterable<CommitID>, allUnappliedUpdates:ReadonlySet<CommitID>, getParentIds:(commitId:CommitID) => Iterable<CommitID>, into:Set<CommitID>=new Set()) : Iterable<CommitID> {
	// "You can iterate through the elements of a set in insertion order"
	// -- https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Set
	// Therefore no need to keep separate set and 
	for( const need of needles ) {
		if( !allUnappliedUpdates.has(need) ) {
			// Not in the set that we care about; skip it
		}
		if( !into.has(need) ) {
			buildUnappliedUpdateList(getParentIds(need), allUnappliedUpdates, getParentIds, into);
			into.add(need);
		}
	}
	return into;
}

function findUnappliedUpdates<CommitID>(haystack:Iterable<CommitID>, needles:Iterable<CommitID>, getParentIds:(commitId:CommitID) => Iterable<CommitID>) : Iterable<CommitID> {
	// Algorithm?
	// - Concurrently walk haystack and needle's ancestor tree, collecting each into sets
	//   - Concurrent/breadth-first search is important because we have no idea at what depth
	//     we'll find a match.  A depth-first search would have to go to the beginning of time!
	// - When all of the newly-collected needles are already in the haystack set, stop collecting
	// - Remove any items from the needle set that are in the haystack set;
	//   now we have a set containing only unapplied updates.
	// - Recurively up the needle tree, depth-first, adding updates in order into the result list
	//   (which may actually be a Set, so long as it preserves order, which Set does, supposedly)

	const theSet = findUnappliedUpdateSet(haystack, needles, getParentIds);
	return buildUnappliedUpdateList(needles, theSet, getParentIds);
}

function makeEgCrdt<S extends Commit, U extends Commit>(updater:EGParams<S, U>) : CRDT<EGTrackerState<S,U>, U> {
	const allCommits = new Map<CommitID, U>();

	function actuallyApplyInnerUpdate(tracker: EGTrackerState<S, U>, update:U) : S {
		if( update.parentCommitIds.length == 0 ) {
			throw new Error("Can't apply update with no parents!");
		}
		// TODO: Sort by 'depth', then by ID; apply deepest first
		const leftCommitId = update.parentCommitIds[0];
		let leftCommit = tracker.heads[leftCommitId];
		if( leftCommit == undefined ) throw new Error(`actuallyApplyUpdate: state of parent[0], ${update.parentCommitIds[0]}, not yet known!`);
		const appliedTips = new Set<CommitID>(); // Not necessarily just tips, but must include them
		appliedTips.add(leftCommitId);
		for( let p=1; p<update.parentCommitIds.length; ++p ) {
			const rightCommitId = update.parentCommitIds[p];
			const rightCommit = tracker.heads[rightCommitId];
			if( rightCommit == undefined ) throw new Error(`actuallyApplyUpdate: state of parent[${p}], ${update.parentCommitIds[p]}, not yet known!`);
			// TODO: Don't actually need to have statified non-first parents,
			// since they are only used for their updates.
			const subUpdateIds = findUnappliedUpdates(
				appliedTips, [rightCommitId], (commitId:CommitID) => {
					const commit = tracker.heads[commitId];
					if( commit == undefined ) throw new Error(`Can't find parent commit IDs for commit ${commitId} because it's not in memory`);
					return commit.parentCommitIds;
				}
			);
			
			for( const subUpdateId of subUpdateIds ) {
				const subUpdate = allCommits.get(subUpdateId);
				if( subUpdate == undefined ) {
					throw new Error(`Couldn't find data for commit ${subUpdateId} in order to apply it`);
				}
				// TODO: OH NO this will make Kovarex merges
				leftCommit = updater.applyUpdate(leftCommit, subUpdate); // compiler is correct; need to find merge-base, apply all updates
				appliedTips.add(subUpdateId);
			}
		}
		return leftCommit;
	}

	function actuallyApplyUpdate(tracker: EGTrackerState<S, U>, updateId:CommitID, update:U) : EGTrackerState<S, U> {
		return resolveResolveableUpdates({
			heads: {
				...tracker.heads,
				[updateId]: actuallyApplyInnerUpdate(tracker, update),
			},
			unappliedUpdates: withoutKey(tracker.unappliedUpdates, updateId),
		});
	}

	function canApplyUpdate(tracker:EGTrackerState<S,U>, update:U) : boolean {
		for( const p of update.parentCommitIds ) {
			if( tracker.heads[p] == undefined ) {
				return false;
			}
		}
		return true;
	}
	
	function resolveResolveableUpdates(tracker:EGTrackerState<S,U>) : EGTrackerState<S,U> {
		while( true ) {
			const newlyResolved : {[commitId:CommitID]: S} = {};
			let anyResolved = false;
			for( const updateId in tracker.unappliedUpdates ) {
				const update = tracker.unappliedUpdates[updateId as CommitID];
				if( canApplyUpdate(tracker, update) ) {
					newlyResolved[updateId as CommitID] = actuallyApplyInnerUpdate(tracker, update);
					anyResolved = true;
				}
			}
			if( !anyResolved ) return tracker;

			tracker = addResolvedHeads(tracker, newlyResolved);
		}
	}

	return {
		applyUpdate(tracker:EGTrackerState<S,U>, update:U) : EGTrackerState<S,U> {
			const updateId = updater.identifyUpdate(update);

			if( tracker.heads[updateId] != undefined || tracker.unappliedUpdates[updateId] != undefined ) {
				// We already know.
				return tracker;
			}

			const state = updater.getState(update)
			if( state != undefined ) {
				// State is self-contained; don
				return {
					heads: {
						...tracker.heads,
						[updateId]: state,
					},
					unappliedUpdates: tracker.unappliedUpdates,
				}
			}

			// If unable to apply this change, add to unappliedUpdates and return
			for( const p of update.parentCommitIds ) {
				if( tracker.heads[p] == undefined ) {
					return {
						heads: tracker.heads,
						unappliedUpdates: {
							...tracker.unappliedUpdates,
							[updateId]: update,
						}
					}
				}
			}

			// If we get here, then all parents are available
			// and we can apply this update right away to create a new head
			return actuallyApplyUpdate(tracker, updateId, update);
		}
	}
}
