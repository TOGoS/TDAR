// Abstract CRDT that wraps another CRDT with commit-like event/state objects

import { CRDT, TestableCRDT, testCrdt } from './crdt-test.ts';

export const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");

type ObjectKey = string|number;

/**
 * State of tracking updates.  Meta-state, as it were.
 * Probably too inefficient for real-world use,
 * but may be useful for testing and proof-of-concept.
 */
interface EGTrackerState<S, U, CID extends ObjectKey> {
	/**
	 * States of commits that have not been referenced as a parent by any other
	 */
	headCommitIds: ReadonlySet<CID>;
	/*
	 * May be included for testing purposes
	 */
	headCommitStates?: ReadonlyMap<CID, S>;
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
	pendingCommitIds: ReadonlySet<CID>;
}

/**
 * Behavior and commit data accessors for the wrapped state-update system,
 * which doesn't need to be a 'CRDT', as the wrapping CRDT
 * tracks 'commits' which explicitly order the updates.
 * 
 * TODO: Don't bother with commits; just pass CIDs around.
 */
interface EGUpdater<S, U, CID> extends CRDT<S, U> {
	/** What state is represented by a commit with no parents? */
	readonly defaultState : S;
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
	getCommitStoredState(commit:CID) : S|undefined;
	getCommitParents(commit:CID) : CID[];
	/** What update, if any, does this commit represent _beyond the result of merging its parents' updates_ */
	// TODO: 'getCommitUpdate'
	getCommitUpdate(commit:CID) : U;
}

interface TestableEGUpdater<S, U, CID> extends EGUpdater<S, U, CID>, TestableCRDT<S,U> {
	createCommit(parentIds:CID[], update:U, storedState?:S) : CID;
	///** Return an update that has no effect */
	//readonly identityUpdate : U;
}

// deno-lint-ignore no-explicit-any
const EMPTY_SET : ReadonlySet<any> = new Set();
// deno-lint-ignore no-explicit-any
const EMPTY_MAP : ReadonlyMap<any,any> = new Map();

function setWithoutItem<T>( theSet:ReadonlySet<T>, item:T ) : ReadonlySet<T> {
	if( typeof(theSet.has) != 'function' ) {
		console.error("Bad set?", theSet);
	}

	if( !theSet.has(item) ) return theSet;

	const newSet = new Set<T>(theSet);
	newSet.delete(item);
	return newSet;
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

function canGenerateTestCases<S,U,CID>(updater:Partial<TestableEGUpdater<S, U, CID>>) : updater is TestableEGUpdater<S, U, CID> {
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

interface EGCRDTOptions {
	includeHeadStates?: boolean
}

export function makeEgCrdt<S, U, CID extends ObjectKey>(updater:TestableEGUpdater<S, U, CID>, opts?:EGCRDTOptions) : TestableCRDT<EGTrackerState<S,U,CID>, CID>;
export function makeEgCrdt<S, U, CID extends ObjectKey>(updater:EGUpdater<S, U, CID>, opts:EGCRDTOptions={}) : CRDT<EGTrackerState<S,U,CID>, CID> {
	type TS = EGTrackerState<S,U,CID>;

	//// Calculation functions
	// These don't care about the tracker state,
	// and could potentially be used more widely,
	// maybe by putting extra methods on the CRDT object

	// Global append-only commit collection
	const commitStateCache = new Map<CID, S>();
	const includeHeadStates = opts.includeHeadStates ?? false;
	console.log("I make you one with "+(includeHeadStates?"head states":"no head states"));

	const getCommitParents = updater.getCommitParents.bind(updater);
	
	/** Get commit state, either from the cache or by calculating it */
	function getCommitState(cid:CID) : S {
		let state = commitStateCache.get(cid);
		if( state === undefined ) {
			state = calculateCommitState(cid);
			commitStateCache.set(cid, state);
		}
		return state;
	}

	function getCommitStates(cids:Iterable<CID>) : Map<CID,S> {
		const result = new Map<CID,S>();
		for( const cid of cids ) {
			result.set(cid, getCommitState(cid));
		}
		return result;
	}

	/**
	 * Calculate the result of merging several commits (in whatever order they are given)
	 */
	function calculateMergeState(parentCommitIds:CID[]) : S {
		if( parentCommitIds.length == 0 ) {
			return updater.defaultState;
		}
		if( parentCommitIds.length == 1 ) {
			return getCommitState(parentCommitIds[0]);
		}

		// TODO: Sort by 'depth', then by ID; apply deepest first
		const leftCommitId = parentCommitIds[0];

		let state = getCommitState(leftCommitId);

		const appliedTips = new Set<CID>(); // Not necessarily just tips, but must include them
		appliedTips.add(leftCommitId);

		for( let p=1; p<parentCommitIds.length; ++p ) {
			const rightCommitId = parentCommitIds[p];
			const subUpdateIds = findUnappliedUpdates(
				appliedTips,
				[rightCommitId],
				getCommitParents
			);
			
			for( const subUpdateId of subUpdateIds ) {
				const subUpdate = updater.getCommitUpdate(subUpdateId);
				state = updater.applyUpdate(state, subUpdate); // compiler is correct; need to find merge-base, apply all updates
				appliedTips.add(subUpdateId);
			}
		}

		return state;
	}

	function calculateCommitState(commit:CID) : S {
		return (
			updater.getCommitStoredState(commit) ??
			updater.applyUpdate(
				calculateMergeState(updater.getCommitParents(commit)),
				updater.getCommitUpdate(commit)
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
	function actuallyApplyUpdate(tracker:TS, commitId:CID) : TS {
		// Sanity checks:
		const parentCommitIds = getCommitParents(commitId);
		for( const parentCommitId of parentCommitIds ) {
			if( !tracker.processedCommitIds.has(parentCommitId) ) {
				throw new Error(`Can't apply commit ${commitId} to tracker state because parent ${parentCommitId} not yet processed`);
			}
		}

		//const state = calculateCommitState(commitId);
		//commitStateCache.set(commitId, state);
		let newHeadCommitIds = setWithNewItem(tracker.headCommitIds, commitId);
		for( const parentCommitId of parentCommitIds ) {
			newHeadCommitIds = setWithoutItem(newHeadCommitIds, parentCommitId);
		}
		const processedCommitIds = setWithNewItem(tracker.processedCommitIds, commitId);
		if( !tracker.processedCommitIds.has ) {
			throw new Error("Somehow tracker's processedCommitIds not a set: "+tracker.pendingCommitIds);
		}
		return resolveResolveableCommits({
			headCommitIds: newHeadCommitIds,
			headCommitStates: includeHeadStates ? getCommitStates(newHeadCommitIds) : undefined,
			processedCommitIds,
			pendingCommitIds: setWithoutItem(tracker.pendingCommitIds, commitId),
		});
	}

	function canResolveCommitState(tracker:TS, commitId:CID) : boolean {
		for( const p of getCommitParents(commitId) ) {
			if( !tracker.headCommitIds.has(p) ) {
				return false;
			}
		}
		return true;
	}
	
	function resolveResolveableCommits(tracker:TS) : TS {
		updateTracker: while( true ) {
			// Inefficient but simple, since we re-use actuallyApplyUpdate's logic to update the tracker
			for( const commitId of tracker.pendingCommitIds ) {
				if( canResolveCommitState(tracker, commitId) ) {
					tracker = actuallyApplyUpdate(tracker, commitId);
					continue updateTracker;
				}
			}

			return tracker;
		}
	}

	const egcrdt : CRDT<TS,CID> = {
		applyUpdate(tracker:TS, commitId:CID) : TS {
			if( tracker.processedCommitIds.has(commitId) ) return tracker;

			// If unable to apply this change, add to unappliedUpdates and return
			for( const parentId of getCommitParents(commitId) ) {
				if( !tracker.processedCommitIds.has(parentId) ) {
					return {
						headCommitIds: tracker.headCommitIds,
						headCommitStates: includeHeadStates ? tracker.headCommitStates : undefined,
						processedCommitIds: tracker.processedCommitIds,
						pendingCommitIds: setWithNewItem(tracker.pendingCommitIds, commitId),
					}
				}
			}

			// If we get here, then all parents are available
			// and we can apply this update right away to create a new head
			return actuallyApplyUpdate(tracker, commitId);
		},
		getShortDescriptionOfState(tracker:TS) : string {
			const headCommitIds = [];
			for( const cid in tracker.headCommitIds ) {
				headCommitIds.push(shortId(cid));
			}
			headCommitIds.sort();

			const unprocessedCommitIds = [];
			for( const cid in tracker.pendingCommitIds ) {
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
		getShortDescriptionOfUpdate(commitId:CID) : string {
			const info = [`${getCommitParents(commitId).length} parents`];
			if( updater.getShortDescriptionOfUpdate ) {
				info.push(`update:${updater.getShortDescriptionOfUpdate(updater.getCommitUpdate(commitId))}`)
			}
			return `commit { ${info.join('; ')} }`
		}
	}
	if( canGenerateTestCases(updater) ) {
		const testableEgcrdt = egcrdt as TestableCRDT<TS, CID>;
		testableEgcrdt.generateInitialState = () => {
			return {
				headCommitIds: EMPTY_SET,
				headCommitStates: includeHeadStates ? EMPTY_MAP : undefined,
				pendingCommitIds: EMPTY_SET,
				processedCommitIds: EMPTY_SET,
			}
		}
		testableEgcrdt.generateUpdateForState = (tracker: TS) => {
			// Pick 0..3 existing commits to use as parent
			const targetParentCount = Math.floor(0.5 + Math.random() * 3); // Most of the time try to get at least one parent
			const parentCommitIds : CID[] = [];
			for( const commitId of tracker.headCommitIds ) {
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

			return updater.createCommit(parentCommitIds, updater.generateUpdateForState(mergeState));
		}
	}
	return egcrdt;
}



type DemoCommitID = string & {
	[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/SynthGen2100/P0022/CommitID";
};

interface DemoCommit<S, U, CID> {
	parentIds: CID[],
	update: U,
	state?: S,
}

import { BITPRINT_ALGORITHM as SOME_HASH_ALGO } from 'SGP0019PACKAGES/tdccu@0.1/hash.ts';

function makeTestableEgUpdater<S,U>(crdt:TestableCRDT<S,U>) : TestableEGUpdater<S, U, DemoCommitID> {
	type CID = DemoCommitID;
	type C = DemoCommit<S,U,CID>;

	const commits = new Map<CID, C>();

	function identifyCommit(commit:C) : CID {
		const hasher = SOME_HASH_ALGO.createHasher();
		hasher.update(new TextEncoder().encode(JSON.stringify(commit)));
		return SOME_HASH_ALGO.getUrn(new Uint8Array(hasher.digest()))+"#"; // '#' meaning 'subject of'
	}
	function storeCommit(commit:C) : CID {
		const commitId = identifyCommit(commit);
		commits.set(commitId, commit);
		return commitId;
	}
	function getCommit(commitId:CID) : C {
		const c = commits.get(commitId);
		if( c == undefined ) {
			throw new Error(`No such commit: ${commitId}`);
		}
		return c;
	}


	return {
		applyUpdate: crdt.applyUpdate.bind(crdt),
		createCommit(parentIds:DemoCommitID[], update:U, state?:S) {
			return storeCommit({
				parentIds,
				update,
				state,
			});
		},
		generateInitialState: crdt.generateInitialState.bind(crdt),
		generateUpdateForState: crdt.generateUpdateForState.bind(crdt),
		defaultState: crdt.defaultState,
		getCommitParents(commitId:CID) {
			return getCommit(commitId).parentIds;
		},
		getCommitStoredState(commitId:CID) {
			return getCommit(commitId).state;
		},
		getCommitUpdate(commitId:CID) {
			return getCommit(commitId).update;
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
			makeTestableEgUpdater(elementReplacementUpdater),
			{ includeHeadStates: true, }
		), {
			verbose: false,
			iterationCount: 5,
			updatePermutationCount: 3,
		}
	)
});
