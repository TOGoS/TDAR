// Abstract CRDT that wraps another CRDT with commit-like event/state objects

import { CRDT } from './crdt-test.ts';

import { assertEquals } from 'https://deno.land/std@0.119.0/testing/asserts.ts';

export const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");

/*
type CommitID = string & {
	[SCHEMA_SYMBOL]: "http://ns.nuke24.net/SynthGen2100/P0022/CommitID";
};
*/

type ObjectKey = string|number;

interface HasParentCommitIDs<CID> {
	parentCommitIds: CID[]; // IDs of events that are causally before this one
}

interface EGTrackerState<S, U, C, CID extends ObjectKey> {
	/**
	 * States of commits that have not been referenced as a parent by any other
	 */
	headStates: Record<CID, S>;
	/**
	 * IDs of commits that have been processed/resolved.
	 * A new commit can only be processed if all of its parents are in this set;
	 * this ensures that they are processed in order, which is important for maintaining headStates;
	 * otherwise an incoming commit that referenced long ago could be mistaken for a head!
	 */
	processedCommitIds: ReadonlySet<CID>;
	/**
	 * Commits that have not yet been applied
	 */
	pendingCommits: Record<CID, C>;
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
interface EGParams<S, U, C extends HasParentCommitIDs<CID>, CID> {
	/**
	 * Apply the given update to the state, returning a new state.
	 */
	applyUpdate(state:S, update:U) : S;
	identifyCommit(commit:C) : CID;
	/** If state can be trivially extracted from the update (without looking at parents or whatever), do so */
	getState(commit:C) : S|undefined;
	/** What update, if any, does this commit represent beyond the result of merging its parents' updates */
	getUpdate(commit:C) : U;
}

function withoutKey<K extends ObjectKey,V>(obj:Record<K,V>, key:K) : Record<K,V> {
	if( Object.hasOwn(obj, key) ) {
		const copy = {...obj};
		delete copy[key];
		return copy;
	} else {
		return obj;
	}
}
function withoutKeys<K extends string|number|symbol,V>(obj:Record<K,V>, subtrahend:Record<K,unknown>) : Record<K,V> {
	const copy = {...obj};
	for( const k in subtrahend ) delete copy[k];
	return copy;
}

//function addResolvedHeadStates<S,U,C,CID extends ObjectKey>(tracker: EGTrackerState<S, U, C, CID>, resolved: Record<CID, S>) : EGTrackerState<S, U, C, CID> {
//	const headStates = tracker.headStates;
//	for( const )
//	return {
//		headStates,
//		pendingCommits: withoutKeys(tracker.pendingCommits, resolved),
//	}
//}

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

function setWithNewItem<T>(s:ReadonlySet<T>, item:T) : ReadonlySet<T> {
	// Could do some fancy optimization here for the case of loads of
	// sets that are just another set plus one item.
	return new Set(s).add(item);
}

function makeEgCrdt<S, U, C extends HasParentCommitIDs<CID>, CID extends ObjectKey>(updater:EGParams<S, U, C, CID>) : CRDT<EGTrackerState<S,U,C,CID>, C> {
	type TS = EGTrackerState<S,U,C,CID>;

	// Global append-only commit collection
	const commitCache = new Map<CID, C>();
	const commitStateCache = new Map<CID, S>();

	function getCommit(cid:CID, ctx:string) : C {
		const c = commitCache.get(cid);
		if( c === undefined ) {
			throw new Error(`${ctx}: Couldn't find commit ${cid}`);
		}
		return c;
	}

	function getState(cid:CID, ctx:string) : S {
		while( true ) {
			const commit = getCommit(cid, ctx);
			const state = updater.getState(commit);
			if( state != undefined ) return state;
			throw new Error(`Need to get state from commit ${cid} but it does not contain it.  Should we try to calculate it?  idk.`);
		}
	}

	function actuallyApplyInnerUpdate(commit:C) : S {
		if( commit.parentCommitIds.length == 0 ) {
			throw new Error("Can't apply update with no parents!");
		}
		// TODO: Sort by 'depth', then by ID; apply deepest first
		const leftCommitId = commit.parentCommitIds[0];

		let state = getState(leftCommitId, "actuallyApplyUpdate: first parent");

		const appliedTips = new Set<CID>(); // Not necessarily just tips, but must include them
		appliedTips.add(leftCommitId);

		for( let p=1; p<commit.parentCommitIds.length; ++p ) {
			const rightCommitId = commit.parentCommitIds[p];
			const subUpdateIds = findUnappliedUpdates(
				appliedTips,
				[rightCommitId],
				(commitId:CID) => getCommit(commitId, "actuallyApplyUpdate: finding unapplied updates").parentCommitIds
			);
			
			for( const subUpdateId of subUpdateIds ) {
				const subUpdate = updater.getUpdate(getCommit(subUpdateId, "actuallyApplyUpdate: applying other parent updates"));
				state = updater.applyUpdate(state, subUpdate); // compiler is correct; need to find merge-base, apply all updates
				appliedTips.add(subUpdateId);
			}
		}
		return updater.applyUpdate(state, updater.getUpdate(commit));
	}

	/**
	 * Given a single commit whose parents are all resolved,
	 * resolve its state and update the tracker state accordingly.
	 * 
	 * Since this commit was not yet resolved, it is assumed to be a new head!
	 * And since we only process one new commit at a time, we can simply
	 * mark this commit's direct parents as no longer being heads.
	 */
	function actuallyApplyUpdate(tracker:TS, commitId:CID, commit:C) : TS {
		const state = actuallyApplyInnerUpdate(commit);
		commitStateCache.set(commitId, state);
		const newHeads : Record<CID, S> = {
			...tracker.headStates,
			[commitId]: state,
		};
		for( const parentCommitIds of commit.parentCommitIds ) {
			delete newHeads[parentCommitIds];
		}
		const processedCommitIds = setWithNewItem(tracker.processedCommitIds, commitId);
		return resolveResolveableCommits({
			headStates: newHeads,
			processedCommitIds,
			pendingCommits: withoutKey(tracker.pendingCommits, commitId),
		});
	}

	function canResolveCommitState(tracker:TS, commit:C) : boolean {
		for( const p of commit.parentCommitIds ) {
			if( tracker.headStates[p] == undefined ) {
				return false;
			}
		}
		return true;
	}
	
	function resolveResolveableCommits(tracker:TS) : TS {
		updateTracker: while( true ) {
			// Inefficient but simple, since we re-use actuallyApplyUpdate's logic to update the tracker
			for( const commitId in tracker.pendingCommits ) {
				const commit = tracker.pendingCommits[commitId as CID];
				if( canResolveCommitState(tracker, commit) ) {
					tracker = actuallyApplyUpdate(tracker, commitId, commit);
					continue updateTracker;
				}
			}

			return tracker;
		}
	}

	return {
		applyUpdate(tracker:TS, commit:C) : TS {
			const commitId = updater.identifyCommit(commit);

			if( tracker.headStates[commitId] != undefined || tracker.pendingCommits[commitId] != undefined ) {
				// We already know.
				return tracker;
			}

			const state = updater.getState(commit)
			if( state != undefined ) {
				// State is self-contained; don
				return {
					headStates: {
						...tracker.headStates,
						[commitId]: state,
					},
					processedCommitIds: setWithNewItem(tracker.processedCommitIds, commitId),
					pendingCommits: tracker.pendingCommits,
				}
			}

			// If unable to apply this change, add to unappliedUpdates and return
			for( const p of commit.parentCommitIds ) {
				if( tracker.headStates[p] == undefined ) {
					return {
						headStates: tracker.headStates,
						processedCommitIds: tracker.processedCommitIds,
						pendingCommits: {
							...tracker.pendingCommits,
							[commitId]: commit,
						}
					}
				}
			}

			// If we get here, then all parents are available
			// and we can apply this update right away to create a new head
			return actuallyApplyUpdate(tracker, commitId, commit);
		}
	}
}
