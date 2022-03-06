interface MultiverseConfig {	
	rawUpdateLevel : number; // 1
	regularSnapshotLevel : number; // 2
	saveSnapshotLevel : number; // 3
	archiveSnapshotLevel : number; // 4
}

interface MultiverseState<CID> {
	/** IDs of all commits not yet referenced by another at the same level */
	headCommitIdsByLevel : Map<number, Set<CID>>;
	/** IDs of all commits not yet referenced by another across all levels */
	headCommitIds : Set<CID>;
	/** ID of latest commit that contains updates that we care about, or undefined if we don't have anything we care about */
	latestAcceptableCommitId : CID|undefined;
	processedCommitIds : Set<CID>;
	pendingCommitIds : Set<CID>;
}

/*

Goal: Many people are independently pushing new commit states.
One of the states is, by some heuristic, considered 'canonical'.

I might have my own updates, in which case I want to publish my own commit
and have it become canonical, or the parent of a canonical commit.
A commit is 'acceptable' if it contains all of our own updates
(if 'our own set of updates' is empty, then any commit is acceptable!).

The goal is to have the 'canonical' head also be 'acceptable'.

For simplicity, it is probably best if we keep our own update to a single
commit at a time, whose ancestry includes the previous update.

Scenario: The canonical one contains my update, and I want to make a new update.
Solution: I post a new commit with the canonical commit as a parent with my update.
Data required:
- The current head
- My update

Scenario: The canonical commit contains all of my updates.
Solution: Nothing needs to be done.
Data required:
- Current set of heads
- My update

Scenario: The canonical commit does *not* contain an update.
Solution:
- Create a merge commit which merges the canonical commit with our pupdate
- Upon pushing this out, it will necessarily look like the canonical commit to us,
  since it used the canonical one as a parent!
Data required:
- Current set of heads
- My update

The scenarios when the canonical commit 'higher level' than ours
do not need to be handled any differently.
Always try to build on the current canonical commit, regardless of level.

*/

interface HasSequenceNumber {
	sequenceNumber : number;
}

interface CommitInfoAccessor<C, CID> {
	fetchCommits(ids:Iterable<CID>) : Promise<Map<CID,C>>;
	hasAncestor(id:CID, ancestorId:CID) : boolean|undefined;
}

function getCanonicalHeadCommitId<CID>(headCommits:Map<CID,HasSequenceNumber>) : CID|undefined {
	let winningSequenceNumber = 0;
	let winningId = undefined;
	for( const [k,v] of headCommits.entries() ) {
		if( v.sequenceNumber < winningSequenceNumber ) continue;
		if( winningId && v.sequenceNumber == winningSequenceNumber && k < winningId ) continue;

		winningId = k;
		winningSequenceNumber = v.sequenceNumber;
	}
	return winningId;
}

interface PostMergeCommit<CID> {
	actionName: "post-merge-commit";
	parentIds: CID[];
}

export type MultiversAction<CID> = PostMergeCommit<CID>;

interface MultiverseState2<CID> {
	canonicalCommitId : CID|undefined;
	latestAcceptableCommitId : CID|undefined;
	canonicalCommitIsAcceptable : boolean;
}

export function multiverseActorUpdate<C extends HasSequenceNumber, CID>(
	state:MultiverseState2<CID>
) : Iterable<MultiversAction<CID>> {
	if( state.canonicalCommitIsAcceptable ) return [];
	if( !state.latestAcceptableCommitId ) throw new Error("How can canonical commit be unacceptable if no acceptable commit ID");
	return [
		{
			actionName: "post-merge-commit",
			parentIds: state.canonicalCommitId ? [
				state.canonicalCommitId,
				state.latestAcceptableCommitId,
			] : [state.latestAcceptableCommitId]
		}
	]
}

export interface MultiverseActionContext<C extends HasSequenceNumber,CID> {
	doAction(act:MultiversAction<CID>) : void;
	readonly state : MultiverseState<CID>;
	readonly state2 : MultiverseState2<CID>;
}

export class MultiverseActor<C extends HasSequenceNumber,CID> {
	#context : MultiverseActionContext<C,CID>;
	constructor(context:MultiverseActionContext<C,CID>) {
		this.#context = context;
	}
}
