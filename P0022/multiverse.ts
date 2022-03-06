export const COMMIT_LEVELS = {
	RAW_UPDATE: 1
};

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

function compareCommits<C extends HasSequenceNumber, CID>(a:StoredObjectInfo<C,CID>, b:StoredObjectInfo<C,CID>) {
	if( a.value.sequenceNumber > b.value.sequenceNumber ) return 1;
	if( a.value.sequenceNumber < b.value.sequenceNumber ) return -1;
	if( a.id > b.id ) return 1;
	if( a.id < b.id ) return -1;
	return 0;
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
	level: number;
}
interface PostUpdateCommit<U, CID> {
	actionName: "post-update-commit";
	parentIds: CID[];
	level: number;
	update: U
}

export type MultiversAction<S, U, CID> = PostMergeCommit<CID> | PostUpdateCommit<U, CID>;

interface MultiverseState2<CID> {
	canonicalCommitId : CID|undefined;
	latestAcceptableCommitId : CID|undefined;
	canonicalCommitIsAcceptable : boolean;
}

export function multiverseActorUpdate<S, U, C extends HasSequenceNumber, CID>(
	state: MultiverseState2<CID>,
	commitLevel: number,
) : Iterable<MultiversAction<S, U, CID>> {
	if( state.canonicalCommitIsAcceptable ) return [];
	if( !state.latestAcceptableCommitId ) throw new Error("How can canonical commit be unacceptable if no acceptable commit ID");
	return [
		{
			actionName: "post-merge-commit",
			level: commitLevel,
			parentIds: state.canonicalCommitId ? [
				state.canonicalCommitId,
				state.latestAcceptableCommitId,
			] : [state.latestAcceptableCommitId]
		}
	]
}

import { Commit } from './Commit.ts';
import { CommitManager, CommitInit } from './BlobbyCommitManager.ts';
import StoredObjectInfo from './StoredObjectInfo.ts';
import { Variable, ChangeListenable, ChangeCallback, THE_CHANGE_EVENT } from './Variable.ts';
import { SimpleValueNode } from './value-widgets.ts';
import { Updater } from './Updater.ts';
import { hasAncestor } from './mergeutil.ts';

class CalculatingVariable<T> implements Variable<T>, ChangeListenable {
	#changeListeners = new Set<ChangeCallback>();
	#valueCalculator : ()=>T;
	constructor(calculator : ()=>T) {
		this.#valueCalculator = calculator;
	}
	addEventListener(eventType:"change", cb:ChangeCallback) {
		if( eventType == "change" ) {
			this.#changeListeners.add(cb);
		}
	}
	update() {
		for( const l of this.#changeListeners ) l(THE_CHANGE_EVENT);
	}
	get value() : T {
		return this.#valueCalculator();
	}
}

interface CommitPoster<S, U, C extends Commit<S,U,CID>,CID> {
	enqueueUpdate(commitInfo:StoredObjectInfo<C,CID>) : void;
}

export class MultiverseUpdater<S, U, C extends Commit<S,U,CID>,CID>
implements
	Updater<CID|undefined,U>,
	MultiverseState2<CID>
{
	/** Level to use when creating update or merge commits */
	readonly #commitLevel : number;
	readonly #commitManager : CommitManager<S, U, C, CID>;
	readonly #commitPoster : CommitPoster<S, U, C, CID>;
	readonly #latestAcceptableCommitIdVariable : SimpleValueNode<CID|undefined>;

	readonly #incomingCommitIds : Set<CID> = new Set();

	/** IDs of all commits not yet referenced by another at the same level */
	headCommitIdsByLevel : Map<number, Set<CID>> = new Map();
	/** IDs of all commits not yet referenced by another across all levels */
	headCommits : Map<CID, Commit<S,U,CID>> = new Map();
	/** ID of latest commit that contains updates that we care about, or undefined if we don't have anything we care about */
	latestAcceptableCommitInfo : StoredObjectInfo<C, CID>|undefined = undefined;
	get latestAcceptableCommitId() : CID|undefined {
		return this.latestAcceptableCommitInfo?.id;
	}
	processedCommitIds : Set<CID> = new Set();
	canonicalCommitInfo : StoredObjectInfo<C, CID>|undefined = undefined;
	get canonicalCommitId() {
		return this.canonicalCommitInfo?.id;
	}
	canonicalCommitIsAcceptable = true;

	//// Calculated attributes that may be watched

	/** A copy of the variables inside this object, calculated on demand, for debugging purposes */
	#cachedMultiverseState : MultiverseState<CID>|undefined;
	#cachedStatePromise : Promise<S>|undefined;

	constructor(params: {
		commitManager:CommitManager<S, U, C, CID>,
		commitPoster: CommitPoster<S, U, C, CID>,
		commitLevel: number,
	} ) {
		this.#commitManager = params.commitManager;
		this.#commitPoster = params.commitPoster;
		this.#latestAcceptableCommitIdVariable = new SimpleValueNode<CID|undefined>(undefined);
		this.#commitLevel = params.commitLevel;
	}

	#stateUpdatedSinceLastPublish = false;

	#invalidateCachedMultiverseState() {
		this.#cachedMultiverseState = undefined;
		this.#cachedStatePromise = undefined;
		this.#stateUpdatedSinceLastPublish = true;
	}

	#publishUpdates() {
		if( this.#stateUpdatedSinceLastPublish ) {
			this.multiverseStateVariable.update();
			this.statePromiseVariable.update();
			this.#stateUpdatedSinceLastPublish = false;
		}
	}
	
	get #multiverseState() : MultiverseState<CID> {
		if( this.#cachedMultiverseState == undefined ) {
			this.#cachedMultiverseState = {
				headCommitIds: new Set(this.headCommits.keys()),
				headCommitIdsByLevel: new Map(this.headCommitIdsByLevel), // TODO: Would need to clone contained sets also
				latestAcceptableCommitId: this.latestAcceptableCommitId,
				pendingCommitIds: new Set(this.#incomingCommitIds),
				processedCommitIds: new Set(this.processedCommitIds),
			};
		}
		return this.#cachedMultiverseState;
	}

	get #statePromise() : Promise<S> {
		if( this.#cachedStatePromise == undefined ) {
			this.#cachedStatePromise = this.latestAcceptableCommitId == undefined ?
				Promise.resolve(this.#commitManager.defaultState) :
				this.#commitManager.fetchCommitState(this.latestAcceptableCommitId);
		}
		return this.#cachedStatePromise;
	}

	//// Update logic

	#getNewCommitParentIds() {
		if( this.canonicalCommitInfo == undefined ) {
			if( this.latestAcceptableCommitInfo == undefined ) return [];
			return [this.latestAcceptableCommitInfo.id];
		}
		if( this.canonicalCommitIsAcceptable ) return [this.canonicalCommitInfo.id];
		// Otherwise we should try to make a merge commit
		if( this.latestAcceptableCommitInfo == undefined ) {
			throw new Error("Invalid MultiverseUpdater state: Canonical commit must be acceptable if no acceptable commit!")
		}
		return [
			this.canonicalCommitInfo.id,
			this.latestAcceptableCommitInfo.id,
		];
	}

	async #createAndPostOutgoingCommit(commitInit:CommitInit<S,U,CID>) : Promise<void> {
		const commitInfo = await this.#commitManager.createCommit(commitInit);
		this.#updateStateForOutgoingCommit(commitInfo);
		this.#commitPoster.enqueueUpdate(commitInfo);
		await this.#update();
	}
	
	async #doActions(actions:Iterable<MultiversAction<S, U, CID>>) : Promise<void> {
		for( const act of actions ) {
			switch( act.actionName ) {
			case 'post-merge-commit':
				await this.#createAndPostOutgoingCommit({
					level: act.level,
					parentIds: act.parentIds,
				});
				break;
			case 'post-update-commit':
				await this.#createAndPostOutgoingCommit({
					level: act.level,
					parentIds: act.parentIds,
					update: act.update,
				});
				break;
			default:
				throw new Error(`Unrecognized action: ${(act as MultiversAction<S, U, CID>).actionName as string}`);
			}
		}
	}
	
	/**
	 * Update the head list, but don't immediately recalculate canonical/acceptable info.
	 * This method exists purely to avoid doing redundant work
	 * by callers who will call #refigureCanonicalHead themself.
	 */
	#updateStateForHeadCommitWithoutHeadRefiguring(commitInfo:StoredObjectInfo<C,CID>) : void {
		// Sanity check
		if( this.processedCommitIds.has(commitInfo.id) ) {
			throw new Error(`Commit ${commitInfo.id} has already been processed!`);
		}
		for( const parentId of commitInfo.value.parentIds ) {
			if( !this.processedCommitIds.has(parentId) ) throw new Error(`Can't process commit ${commitInfo.id} because parent ${parentId} has not been processed!`);
		}
		this.headCommits.set(commitInfo.id, commitInfo.value);
		for( const parentId of commitInfo.value.parentIds ) {
			this.headCommits.delete(parentId);
			if( !this.processedCommitIds.has(parentId) ) throw new Error(`Can't process commit ${commitInfo.id} because parent ${parentId} has not been processed!`);
		}
		this.processedCommitIds.add(commitInfo.id);
		// return this.#refigureCanonicalHead();
	}

	#updateStateForHeadCommit(commitInfo:StoredObjectInfo<C,CID>) : Promise<void> {
		this.#updateStateForHeadCommitWithoutHeadRefiguring(commitInfo);
		this.#invalidateCachedMultiverseState();
		return this.#refigureCanonicalHead();
	}

	async #refigureCanonicalHead() : Promise<void> {
		const canonicalCommitId = getCanonicalHeadCommitId(this.headCommits);
		this.canonicalCommitInfo = canonicalCommitId ? await this.#commitManager.fetchCommitInfo(canonicalCommitId) : undefined;
		this.canonicalCommitIsAcceptable =
			this.canonicalCommitInfo == undefined ? this.latestAcceptableCommitInfo == undefined :
			this.latestAcceptableCommitInfo == undefined ? true :
			await hasAncestor(this.canonicalCommitId, this.latestAcceptableCommitId, this.#commitManager);
		if( this.canonicalCommitIsAcceptable ) {
			this.latestAcceptableCommitInfo = this.canonicalCommitInfo;
			this.#latestAcceptableCommitIdVariable.update(this.latestAcceptableCommitInfo?.id);
		}
	}

	async #processPendingCommits() : Promise<void> {
		if( this.#incomingCommitIds.size == 0 ) return;

		for( const pending of this.#incomingCommitIds ) {
			const commitInfo = await this.#commitManager.fetchCommitInfo(pending);
			if( this.#isProcessable(commitInfo) ) {
				console.log(`Will process pending commit ${commitInfo.id}:`, commitInfo.value);
				this.#updateStateForHeadCommitWithoutHeadRefiguring(commitInfo);
				this.#incomingCommitIds.delete(pending);
			} else {
				console.log(`Cannot yet process pending commit ${commitInfo.id}`);
			}
		}
		
		this.#invalidateCachedMultiverseState();
		return this.#refigureCanonicalHead();
	}

	async #update() : Promise<void> {
		await this.#processPendingCommits();
		// Do whatever we need to do in response to incoming commits
		await this.#doActions(multiverseActorUpdate(this, this.#commitLevel));
		// Update the latest acceptable state variable
		this.#publishUpdates();
	}

	#isProcessable(commitInfo:StoredObjectInfo<C,CID>) : boolean {
		for( const parentId of commitInfo.value.parentIds ) {
			if( !this.processedCommitIds.has(parentId) ) return false;
		}
		return true;
	}

	async #updateStateForOutgoingCommit(commitInfo:StoredObjectInfo<C,CID>) : Promise<void> {
		if( this.latestAcceptableCommitInfo != undefined && commitInfo.value.sequenceNumber < this.latestAcceptableCommitInfo.value.sequenceNumber ) {
			throw new Error("Outgoing commit has sequence number < previous acceptable commit!");
		}
		// By definition, the latest outgoing commit (if valid according to the above check) is the latest acceptable
		this.latestAcceptableCommitInfo = commitInfo;
		await this.#updateStateForHeadCommit(commitInfo);
		this.#publishUpdates();
	}

	//// Keep thing sane by doing updates in one virtual 'thread'

	#updateThread = Promise.resolve();
	#enqueueUpdate( cb:() => Promise<void> ) : void {
		// Here we could do something more fancy like...
		// process all commits, but defer e.g. figuring of final state
		// until there are no updates queued.
		this.#updateThread = this.#updateThread.then(cb);
	}

	//// Handle incoming commits

	enqueueIncomingCommit(commitInfo:StoredObjectInfo<C,CID>) : void {
		this.#incomingCommitIds.add(commitInfo.id);
		this.#enqueueUpdate(() => this.#update());
	}

	//// Updater implementation

	get value() : CID|undefined {
		return this.latestAcceptableCommitId;
	}

	addEventListener(eventName:"change", cb:ChangeCallback) {
		this.#latestAcceptableCommitIdVariable.addEventListener(eventName, cb);
	}

	enqueueUpdate(update:U) {
		this.#enqueueUpdate(() => this.#createAndPostOutgoingCommit({
			level: this.#commitLevel,
			parentIds: this.#getNewCommitParentIds(),
			update
		}))
	}

	get updatesAppliedPromise() : Promise<void> {
		return this.#updateThread;
	}
	
	//// Let you watch the state
	 
	readonly multiverseStateVariable = new CalculatingVariable(() => this.#multiverseState);
	readonly statePromiseVariable = new CalculatingVariable<Promise<S>>(() => this.#statePromise)
}
