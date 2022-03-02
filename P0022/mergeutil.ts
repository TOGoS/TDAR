//// Commit graph wrangling: find unmerged commits

// Throughout here I use 'fetch' to mean 'get, but async'

type AsyncParentListFunction<CID> = (commitId:CID) => Promise<Iterable<CID>>;

interface CommitParentFetcher<CID> {
	fetchCommitParentIds(commitId:CID) : Promise<CID[]>;
}

export async function findUnappliedUpdateSet<CID>(haystack:Iterable<CID>, needles:Iterable<CID>, util:CommitParentFetcher<CID>) : Promise<Set<CID>> {
	const haySet = new Set<CID>(haystack);
	const needleSet = new Set<CID>();

	let newNeedles = new Set<CID>(needles); // Oldest generation, will be added to needleSet if not in haySet
	let newHay = new Set<CID>(haystack); // Oldest generation, included in haySet but parents might not be
	let continueCollectingNeedles = true; // True until newNeedles is empty, i.e. true until needleSet is done being built
	while( continueCollectingNeedles ) {
		const newNeedleParents = new Set<CID>();
		continueCollectingNeedles = false;
		for( const needle of newNeedles ) {
			if( !needleSet.has(needle) && !haySet.has(needle) ) {
				continueCollectingNeedles = true;
				needleSet.add(needle);
				for( const parentId of await util.fetchCommitParentIds(needle) ) {
					newNeedleParents.add(parentId);
				}
				continue;
			}
		}
		newNeedles = newNeedleParents;

		const newHayParents = new Set<CID>();
		for( const hay of newHay ) {
			for( const parentId of await util.fetchCommitParentIds(hay) ) {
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

export async function buildUnappliedUpdateList<CID>(needles:Iterable<CID>, allUnappliedUpdates:ReadonlySet<CID>, util:CommitParentFetcher<CID>, into:Set<CID>=new Set()) : Promise<Iterable<CID>> {
	// "You can iterate through the elements of a set in insertion order"
	// -- https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Set
	// Therefore no need to keep separate set and 
	for( const need of needles ) {
		if( !allUnappliedUpdates.has(need) ) {
			// Not in the set that we care about; skip it
		}
		if( !into.has(need) ) {
			buildUnappliedUpdateList(await util.fetchCommitParentIds(need), allUnappliedUpdates, util, into);
			into.add(need);
		}
	}
	return into;
}

export async function findUnappliedUpdates<CID>(haystack:Iterable<CID>, needles:Iterable<CID>, util:CommitParentFetcher<CID>) : Promise<Iterable<CID>> {
	// Algorithm?
	// - Concurrently walk haystack and needle's ancestor tree, collecting each into sets
	//   - Concurrent/breadth-first search is important because we have no idea at what depth
	//     we'll find a match.  A depth-first search would have to go to the beginning of time!
	// - When all of the newly-collected needles are already in the haystack set, stop collecting
	// - Remove any items from the needle set that are in the haystack set;
	//   now we have a set containing only unapplied updates.
	// - Recurively up the needle tree, depth-first, adding updates in order into the result list
	//   (which may actually be a Set, so long as it preserves order, which Set does, supposedly)

	const theSet = await findUnappliedUpdateSet(haystack, needles, util);
	return buildUnappliedUpdateList(needles, theSet, util);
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
	getCachedCommitState(commitId:CID) : Promise<S>;
	getCommitState(commitId:CID) : Promise<S>;
	getCommitUpdate(commitId:CID) : Promise<U>;
	applyUpdate(state:S, update:U) : Promise<S>;
}

export async function calculateMergeState<S, U, CID>(parentCommitIds:CID[], mergeUtil:MergeUtil<S,U,CID>) : Promise<S> {
	if( parentCommitIds.length == 0 ) {
		return Promise.resolve(mergeUtil.defaultState);
	}
	if( parentCommitIds.length == 1 ) {
		return mergeUtil.getCommitState(parentCommitIds[0]);
	}

	const leftCommitId = parentCommitIds[0];

	let state = await mergeUtil.getCommitState(leftCommitId);

	const appliedTips = new Set<CID>(); // Not necessarily just tips, but must include them
	appliedTips.add(leftCommitId);

	for( let p=1; p<parentCommitIds.length; ++p ) {
		const rightCommitId = parentCommitIds[p];
		const subUpdateIds = await findUnappliedUpdates(
			appliedTips,
			[rightCommitId],
			mergeUtil
		);
		
		for( const subUpdateId of subUpdateIds ) {
			const subUpdate = await mergeUtil.getCommitUpdate(subUpdateId);
			state = await mergeUtil.applyUpdate(state, subUpdate); // compiler is correct; need to find merge-base, apply all updates
			appliedTips.add(subUpdateId);
		}
	}
	
	return state;
}

export async function calculateCommitState<S,U,CID>(commitId:CID, mergeUtil:MergeUtil<S,U,CID>) : Promise<S> {
	return (
		mergeUtil.getCachedCommitState(commitId) ??
		mergeUtil.applyUpdate(
			await calculateMergeState(await mergeUtil.fetchCommitParentIds(commitId), mergeUtil),
			await mergeUtil.getCommitUpdate(commitId)
		)
	);
}
