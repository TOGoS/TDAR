//// Commit graph wrangling: find unmerged commits

// Throughout here I use 'fetch' to mean 'get, but async'

type AsyncParentListFunction<CID> = (commitId:CID) => Promise<Iterable<CID>>;

interface CommitParentFetcher<CID> {
	fetchCommitAllParentIds(commitId:CID) : Promise<CID[]>;
}

export async function findUnappliedUpdateSet<CID>(minuendHeads:ReadonlySet<CID>, subtrahendHeads:ReadonlySet<CID>, util:CommitParentFetcher<CID>) : Promise<Set<CID>> {
	const subtrahend = new Set(subtrahendHeads);
	const difference = new Set<CID>();

	let minuendFront = new Set<CID>(minuendHeads); // Oldest generation, will be added to needleSet if not in haySet
	let subtrahendFront = new Set<CID>(subtrahend); // Oldest generation, included in haySet but parents might not be
	let shouldGrowDifference = true; // True until newNeedles is empty, i.e. true until needleSet is done being built
	// TODO: Might be good to, when growing subtrahend set, if adding something that was previously added to the minuend set,
	// pause growing the minuend set until that stops happening.
	// also!  if there are sequence numbers (where commits must always have a higher number than any of their parents),
	// could lean on those.
	let shouldGrowDifferenceThisStep = true;
	while( shouldGrowDifference ) {
		if( shouldGrowDifferenceThisStep ) {
			const newMinuendParents = new Set<CID>();
			shouldGrowDifference = false;
			for( const needle of minuendFront ) {
				if( !difference.has(needle) && !subtrahend.has(needle) ) {
					shouldGrowDifference = true;
					difference.add(needle);
					for( const parentId of await util.fetchCommitAllParentIds(needle) ) {
						newMinuendParents.add(parentId);
					}
					continue;
				}
			}
			minuendFront = newMinuendParents;
		} else {
			shouldGrowDifferenceThisStep = true;
		}

		const newSubtrahendFront = new Set<CID>();
		for( const hay of subtrahendFront ) {
			for( const parentId of await util.fetchCommitAllParentIds(hay) ) {
				if( !subtrahend.has(parentId) ) {
					newSubtrahendFront.add(parentId);
					subtrahend.add(parentId);
				}
				if( difference.has(parentId) ) {
					difference.delete(parentId);
					// Pause until subtrahend catches up
					shouldGrowDifferenceThisStep = false;
				}
				if( minuendFront.has(parentId) ) {
					minuendFront.delete(parentId);
					// Don't need to pause for this; removing it from the front set is sufficient,
					// since it hasn't been added to difference yet.
				}
			}
		}
		subtrahendFront = newSubtrahendFront;
	}
	for( const nettle of difference ) {
		// Sanity check for above logic
		if( subtrahend.has(nettle) ) {
			throw new Error("Hmm, step logic should have been sufficient to remove all items in subtrahend from difference");
			// difference.delete(nettle);
		}
	}
	return difference;
}

export async function buildUnappliedUpdateList<CID>(needles:Iterable<CID>, allUnappliedUpdates:ReadonlySet<CID>, util:CommitParentFetcher<CID>, into:Set<CID>=new Set()) : Promise<Iterable<CID>> {
	// "You can iterate through the elements of a set in insertion order"
	// -- https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Set
	// Therefore no need to keep separate set and 
	for( const need of needles ) {
		if( !allUnappliedUpdates.has(need) ) {
			// Not in the set that we care about; skip it
			continue;
		}
		if( !into.has(need) ) {
			buildUnappliedUpdateList(await util.fetchCommitAllParentIds(need), allUnappliedUpdates, util, into);
			into.add(need);
		}
	}
	return into;
}

/**
 * 
 * @param toBeAppliedHeads set of commit IDs for which we are finding all updates not already included in appliedHeads
 * @param appliedHeads set of base commit IDs
 * @param util 
 * @returns 
 */
export async function findUnappliedUpdates<CID>(toBeAppliedHeads:Iterable<CID>, appliedHeads:Set<CID>, util:CommitParentFetcher<CID>) : Promise<Iterable<CID>> {
	// Formerly, appliedHeads = haystack, and toBeAppliedHeads = needles, which were terrible names,
	// even as I was using them

	// Algorithm?
	// - Concurrently walk haystack and needle's ancestor tree, collecting each into sets
	//   - Concurrent/breadth-first search is important because we have no idea at what depth
	//     we'll find a match.  A depth-first search would have to go to the beginning of time!
	// - When all of the newly-collected needles are already in the haystack set, stop collecting
	// - Remove any items from the needle set that are in the haystack set;
	//   now we have a set containing only unapplied updates.
	// - Recurively up the needle tree, depth-first, adding updates in order into the result list
	//   (which may actually be a Set, so long as it preserves order, which Set does, supposedly)

	const difference = await findUnappliedUpdateSet(new Set(toBeAppliedHeads), appliedHeads, util);
	return buildUnappliedUpdateList(toBeAppliedHeads, difference, util);
}

//// 

/** MergeUtil as in the utility needed by the merge functions to access commits and apply updates */
export interface MergeUtil<S, U, CID> extends CommitParentFetcher<CID> {
	readonly defaultState : S;
	/**
	 * Return the state of the commit only if it does not need to be calculated,
	 * either because it is cached, or because the commit includes its state.
	 * (Because this function may be called in the process of getCommitState)
	 */
	fetchCachedCommitState(commitId:CID) : Promise<S|undefined>;
	/**
	 * Fetch the logical state associade with a commit, calculating it if necessary.
	 * Multiple calls to fetch state of the same commit are encouraged to return the same promise.
	 */
	fetchCommitState(commitId:CID) : Promise<S>;
	/**
	 * Fetch the logical update associated with a commit, which may be stored or calculated.
	 */
	fetchCommitUpdate(commitId:CID) : Promise<U>;
	applyUpdateAsync(state:S, update:U) : Promise<S>;
}

// TODO: Factor collection of updates into a function that returns an AsyncIterable of updates to be applied,
// so that it can also be used to aggregate updates from sub-parents.
// 
// May also want to (and this changes the algorithm) combine strings of updates before merging.
// That would allow some sequences to work that otherwise would not, such as this sequence;
//   [append("foo"), append("bar"), deleteAt(1)]
// In that case, the reduced sequence would become simply [append("foo")]),
// which would play more nicely when the whole thing is merged (otherwise the delete
// might end up deleting something added by a different commit).
// And that thought leads to the thought that rather than having separate state and updates,
// state should simply be a simple case of update, so that applyUpdate(state,update) is the same function as combineUpdate(update1,update2)
export async function calculateMergeState<S, U, CID>(parentCommitIds:CID[], mergeUtil:MergeUtil<S,U,CID>) : Promise<S> {
	if( parentCommitIds.length == 0 ) {
		return Promise.resolve(mergeUtil.defaultState);
	}
	if( parentCommitIds.length == 1 ) {
		return mergeUtil.fetchCommitState(parentCommitIds[0]);
	}

	const leftCommitId = parentCommitIds[0];

	let state = await mergeUtil.fetchCommitState(leftCommitId);

	const appliedTips = new Set<CID>(); // Not necessarily just tips, but must include them
	appliedTips.add(leftCommitId);

	for( let p=1; p<parentCommitIds.length; ++p ) {
		const rightCommitId = parentCommitIds[p];
		const subUpdateIds = await findUnappliedUpdates(
			[rightCommitId],
			appliedTips,
			mergeUtil
		);
		
		for( const subUpdateId of subUpdateIds ) {
			const subUpdate = await mergeUtil.fetchCommitUpdate(subUpdateId);
			state = await mergeUtil.applyUpdateAsync(state, subUpdate); // compiler is correct; need to find merge-base, apply all updates
			appliedTips.add(subUpdateId);
		}
	}
	
	return state;
}

export async function calculateCommitState<S,U,CID>(commitId:CID, mergeUtil:MergeUtil<S,U,CID>) : Promise<S> {
	const cached = await mergeUtil.fetchCachedCommitState(commitId);
	return (
		cached ??
		mergeUtil.applyUpdateAsync(
			await calculateMergeState(await mergeUtil.fetchCommitAllParentIds(commitId), mergeUtil),
			await mergeUtil.fetchCommitUpdate(commitId)
		)
	);
}

interface CommitSequenceNumberFetcher<CID> {
	fetchCommitSequenceNumber(commitId:CID) : Promise<number>;
}

async function hasAncestor2<CID>(id:CID, ancestorId:CID, ancestorSn:number, mergeUtil:CommitParentFetcher<CID>&CommitSequenceNumberFetcher<CID>) : Promise<boolean> {
	if( id == ancestorId ) return true;

	const sn = await mergeUtil.fetchCommitSequenceNumber(id);
	if( sn <= ancestorSn ) return false;

	for( const parentId of await mergeUtil.fetchCommitAllParentIds(id) ) {
		if( await hasAncestor2(parentId, ancestorId, ancestorSn, mergeUtil) ) return true;
	}
	return false;
}

export async function hasAncestor<CID>(id:CID, ancestorId:CID, mergeUtil:CommitParentFetcher<CID>&CommitSequenceNumberFetcher<CID>) : Promise<boolean> {
	if( id == ancestorId ) return true;

	return hasAncestor2(id, ancestorId, await mergeUtil.fetchCommitSequenceNumber(ancestorId), mergeUtil);
}
