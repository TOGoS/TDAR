// Abstract CRDT that wraps another CRDT with commit-like event/state objects

import { CRDT, TestableCRDT, testCrdt } from './crdt-test.ts';

import { assertEquals } from 'https://deno.land/std@0.119.0/testing/asserts.ts';

export const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");

type ObjectKey = string|number;

interface HasParentCommitIDs<CID> {
	parentCommitIds: CID[]; // IDs of events that are causally before this one
}

/**
 * State of tracking updates.  Meta-state, as it were.
 * Probably too inefficient for real-world use,
 * but may be useful for testing and proof-of-concept.
 */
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
 * Behavior and commit data accessors for the wrapped state-update system,
 * which doesn't need to be a 'CRDT', as the wrapping CRDT
 * tracks 'commits' which explicitly order the updates.
 * 
 * TODO: Don't bother with commits; just pass CIDs around.
 */
interface EGUpdater<S, U, C extends HasParentCommitIDs<CID>, CID> extends CRDT<S, U> {
	/** What state is represented by a commit with no parents? */
	readonly defaultState : S;
	identifyCommit(commit:C) : CID;
	/**
	 * As an optimization (to avoid all of history having to be replayed for newcomers),
	 * some commits may store a snapshot of the state that
	 * results from applying this commit's updates to the result of merging
	 * its parents' updates, in which case this will return that stored state,
	 * which must be exactly the same as if the commit were resolved
	 * by applying the updates.
	 * 
	 * Otherwise it should return undefined.
	 */
	// TODO: 'getCommitStoredState', or remove entirely and let this be done by a separate system
	getStoredState(commit:C) : S|undefined;
	/** What update, if any, does this commit represent beyond the result of merging its parents' updates */
	// TODO: 'getCommitUpdate'
	getUpdate(commit:C) : U;
}

interface TestableEGUpdater<S, U, C extends HasParentCommitIDs<CID>, CID> extends EGUpdater<S, U, C, CID>, TestableCRDT<S,U> {
	createCommit(parentIds:CID[], update:U, storedState?:S) : C;
	///** Return an update that has no effect */
	//readonly identityUpdate : U;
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
					newNeedleParents.add(parentId);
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

function buildUnappliedUpdateList<CID>(needles:Iterable<CID>, allUnappliedUpdates:ReadonlySet<CID>, getParentIds:(commitId:CID) => Iterable<CID>, into:Set<CID>=new Set()) : Iterable<CID> {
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

function findUnappliedUpdates<CID>(haystack:Iterable<CID>, needles:Iterable<CID>, getParentIds:(commitId:CID) => Iterable<CID>) : Iterable<CID> {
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

function canGenerateTestCases<S,U,C extends HasParentCommitIDs<CID>,CID>(updater:Partial<TestableEGUpdater<S, U, C, CID>>) : updater is TestableEGUpdater<S, U, C, CID> {
	if( updater.generateInitialState && updater.generateUpdateForState && updater.createCommit ) return true;
	return false;
}

function shortId(id:string) {
	let m;
	if( (m = /^urn:(?:sha1|bitprint):(.{6})/.exec(id)) != undefined ) {
		return m[1];
	}
	if( (m = /^urn:uuid:(.{6})/.exec(id)) != undefined ) {
		return m[1];
	}
	return id;
}

function shortList<T>(list:T[], count:number, tersifier:(item:T)=>string) : string[] {
	const res : string[] = [];
	if( list.length > count ) {
		for( let i=0; i<count-1; ++i ) {
			res.push(tersifier(list[i]));
		}
		res.push("...");
	} else {
		for( const item of list ) res.push(tersifier(item))
	}
	return res;
}

export function makeEgCrdt<S, U, C extends HasParentCommitIDs<CID>, CID extends ObjectKey>(updater:TestableEGUpdater<S, U, C, CID>) : TestableCRDT<EGTrackerState<S,U,C,CID>, C>;
export function makeEgCrdt<S, U, C extends HasParentCommitIDs<CID>, CID extends ObjectKey>(updater:EGUpdater<S, U, C, CID>) : CRDT<EGTrackerState<S,U,C,CID>, C> {
	type TS = EGTrackerState<S,U,C,CID>;

	//// Calculation functions
	// These don't care about the tracker state,
	// and could potentially be used more widely,
	// maybe by putting extra methods on the CRDT object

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

	function getCachedCommitState(cid:CID, ctx:string) : S {
		const state = commitStateCache.get(cid);
		if( state === undefined ) {
			throw new Error(`${ctx}: State not cached for commit ${cid}`);
		}
		return state;
	}

	/** Get commit state, either from the cache or by calculating it */
	function getCommitState(cid:CID, ctx:string) : S {
		let state = commitStateCache.get(cid);
		if( state === undefined ) {
			state = calculateCommitState(getCommit(cid, ctx));
			commitStateCache.set(cid, state);
		}
		return state;
	}

	/**
	 * Calculate the result of merging several commits (in whatever order they are given)
	 */
	function calculateMergeState(parentCommitIds:CID[]) : S {
		if( parentCommitIds.length == 0 ) {
			return updater.defaultState;
		}
		if( parentCommitIds.length == 1 ) {
			return getCommitState(parentCommitIds[0], "calculateMergeState: first and only parent's state");
		}

		// TODO: Sort by 'depth', then by ID; apply deepest first
		const leftCommitId = parentCommitIds[0];

		let state = getCommitState(leftCommitId, "calculateMergeState: first parent");

		const appliedTips = new Set<CID>(); // Not necessarily just tips, but must include them
		appliedTips.add(leftCommitId);

		for( let p=1; p<parentCommitIds.length; ++p ) {
			const rightCommitId = parentCommitIds[p];
			const subUpdateIds = findUnappliedUpdates(
				appliedTips,
				[rightCommitId],
				(commitId:CID) => getCommit(commitId, "calculateMergeState: finding unapplied updates").parentCommitIds
			);
			
			for( const subUpdateId of subUpdateIds ) {
				const subUpdate = updater.getUpdate(getCommit(subUpdateId, "calculateMergeState: applying other parent updates"));
				state = updater.applyUpdate(state, subUpdate); // compiler is correct; need to find merge-base, apply all updates
				appliedTips.add(subUpdateId);
			}
		}

		return state;
	}

	function calculateCommitState(commit:C) : S {
		return (
			updater.getStoredState(commit) ??
			updater.applyUpdate(
				calculateMergeState(commit.parentCommitIds),
				updater.getUpdate(commit)
			)
		);
	}

	//// Tracker updates

	/**
	 * Given a single commit whose parents are all resolved,
	 * resolve its state and update the tracker state accordingly.
	 * 
	 * Since this commit was not yet resolved, it is assumed to be a new head!
	 * And since we only process one new commit at a time, we can simply
	 * mark this commit's direct parents as no longer being heads.
	 */
	function actuallyApplyUpdate(tracker:TS, commitId:CID, commit:C) : TS {
		// Sanity checks:
		for( const parentCommitId of commit.parentCommitIds ) {
			if( !tracker.processedCommitIds.has(parentCommitId) ) {
				throw new Error(`Can't apply commit ${commitId} to tracker state because parent ${parentCommitId} not yet processed`);
			}
		}

		const state = calculateCommitState(commit);
		commitStateCache.set(commitId, state);
		const newHeads : Record<CID, S> = {
			...tracker.headStates,
			[commitId]: state,
		};
		for( const parentCommitId of commit.parentCommitIds ) {
			delete newHeads[parentCommitId];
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
				const commit = tracker.pendingCommits[commitId];
				if( canResolveCommitState(tracker, commit) ) {
					tracker = actuallyApplyUpdate(tracker, commitId, commit);
					continue updateTracker;
				}
			}

			return tracker;
		}
	}

	const egcrdt : CRDT<TS,C> = {
		applyUpdate(tracker:TS, commit:C) : TS {
			const commitId = updater.identifyCommit(commit);

			if( tracker.processedCommitIds.has(commitId) ) return tracker;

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
		},
		getShortDescriptionOfState(tracker:TS) : string {
			const headCommitIds = [];
			for( const cid in tracker.headStates ) {
				headCommitIds.push(shortId(cid));
			}
			headCommitIds.sort();

			const unprocessedCommitIds = [];
			for( const cid in tracker.pendingCommits ) {
				unprocessedCommitIds.push(shortId(cid));
			}
			unprocessedCommitIds.sort();

			const info = [
				`${headCommitIds.length} heads:${shortList(headCommitIds, 3, shortId).join(',')}`,
				`${tracker.processedCommitIds.size} processed`,
				`${unprocessedCommitIds.length} unprocessed:${shortList(unprocessedCommitIds, 3, shortId).join(',')}`
			];

			return `tracker { ${info.join('; ')} }`
		},
		getShortDescriptionOfUpdate(commit:C) : string {
			const info = [`${commit.parentCommitIds.length} parents`];
			if( updater.getShortDescriptionOfUpdate ) {
				info.push(`update:${updater.getShortDescriptionOfUpdate(updater.getUpdate(commit))}`)
			}
			return `commit { ${info.join('; ')} }`
		}
	}
	if( canGenerateTestCases(updater) ) {
		const testableEgcrdt = egcrdt as TestableCRDT<TS, C>;
		testableEgcrdt.generateInitialState = () => {
			return {
				headStates: {} as Record<CID, S>,
				pendingCommits: {} as Record<CID, C>,
				processedCommitIds: new Set<CID>(),
			}
		}
		testableEgcrdt.generateUpdateForState = (tracker: TS) => {
			// Pick 0..3 existing commits to use as parent
			const targetParentCount = Math.floor(0.5 + Math.random() * 3); // Most of the time try to get at least one parent
			const parentCommitIds : CID[] = [];
			for( const commitId in tracker.headStates ) {
				if( parentCommitIds.length >= targetParentCount ) break;
				if( Math.random() < 0.3 ) {
					parentCommitIds.push(commitId);
				}
			}
			for( const commitId of tracker.processedCommitIds ) {
				if( parentCommitIds.length >= targetParentCount ) break;
				if( Math.random() < 0.3 ) {
					parentCommitIds.push(commitId);
				}
			}
			// And generate a random update
			const mergeState = calculateMergeState(parentCommitIds);

			const commit = updater.createCommit(parentCommitIds, updater.generateUpdateForState(mergeState));
			// Need to store since we look them up by ID (see 3 lines up)
			commitCache.set(updater.identifyCommit(commit), commit);
			return commit;
		}
	}
	return egcrdt;
}



type DemoCommitID = string & {
	[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/SynthGen2100/P0022/CommitID";
};

interface DemoCommit<S, U, CID> extends HasParentCommitIDs<CID> {
	parentCommitIds: CID[],
	update: U,
	state?: S,
}

import { BITPRINT_ALGORITHM as SOME_HASH_ALGO } from 'SGP0019PACKAGES/tdccu@0.1/hash.ts';

function makeTestableEgUpdater<S,U>(crdt:TestableCRDT<S,U>) : TestableEGUpdater<S, U, DemoCommit<S, U, DemoCommitID>, DemoCommitID> {
	type CID = DemoCommitID;
	type C = DemoCommit<S,U,CID>;
	return {
		applyUpdate: crdt.applyUpdate.bind(crdt),
		createCommit(parentCommitIds:DemoCommitID[], update:U, state?:S) {
			return {
				parentCommitIds,
				update,
				state,
			}
		},
		generateInitialState: crdt.generateInitialState.bind(crdt),
		generateUpdateForState: crdt.generateUpdateForState.bind(crdt),
		defaultState: crdt.defaultState,
		getStoredState(commit:C) {
			return commit.state;
		},
		getUpdate(commit:C) {
			return commit.update;
		},
		identifyCommit(commit:C) : DemoCommitID {
			const hasher = SOME_HASH_ALGO.createHasher();
			hasher.update(new TextEncoder().encode(JSON.stringify(commit)));
			return SOME_HASH_ALGO.getUrn(new Uint8Array(hasher.digest()));
		},
		getShortDescriptionOfState: crdt.getShortDescriptionOfState ? crdt.getShortDescriptionOfState.bind(crdt) : undefined,
		getShortDescriptionOfUpdate: crdt.getShortDescriptionOfUpdate ? crdt.getShortDescriptionOfUpdate.bind(crdt) : undefined,
	}
}

const someStrings = ["Jim", "Joe", "Bob", "Sally", "Susan", "Tim B", "Tim W", "Tim H"];
const elementReplacementUpdater : TestableCRDT<string[],{offset: number, value:string}> = {
	applyUpdate(state:string[], update:{offset: number, value:string}) {
		const newState = [...state];
		while( newState.length < update.offset+1 ) newState.push("");
		newState[update.offset] = update.value;
		return newState;
	},
	defaultState: [],
	generateInitialState() { return []; },
	generateUpdateForState(_state:string[]) {
		return {
			offset: Math.floor(Math.random() * 10),
			value: someStrings[Math.floor(Math.random() * someStrings.length)],
		}
	},
	getShortDescriptionOfState(state:string[]) {
		return state.join(",");
	},
	getShortDescriptionOfUpdate(update:{offset:number, value:string}) {
		return `[${update.offset}] = ${update.value}`;
	},
}

Deno.test("commit graph updater", () => {
	testCrdt(
		makeEgCrdt(
			makeTestableEgUpdater(elementReplacementUpdater)
		), {
			verbose: true
		}
	)
});
