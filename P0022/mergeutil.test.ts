import { hasAncestor } from './mergeutil.ts';
import { Commit, isCommit } from './Commit.ts';
import { URI } from 'SGP0019PACKAGES/tdtypes@0.1/synx.ts'

import { AsyncUpdateFunction, AsyncMergeUpdateFunction, BlobbyCommitManager, CommitInit } from './BlobbyCommitManager.ts';

//// 

Deno.test("Does it compile", () => {
	// Oh yeah we're good
});

export const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");
type CommitID = string & {
	[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/SynthGen2100/P0022/CommitID";
};

import { MemoryDatastore } from 'SGP0019PACKAGES/tdccu@0.1/MemoryDatastore.ts';
import { SerializingObjectStore, JSO, STANDARD_JSON_FILE_CODEC, HASHMARK_POSTFIXER, validatingEncoder, MassagingObjectStore } from './SerializingObjectStore.ts';

import { assert, assertEquals, AssertionError } from 'https://deno.land/std@0.119.0/testing/asserts.ts';

function doTheTests() {
	type CID = CommitID;
	type S = number;
	type U = number;
	type C = Commit<S,U,CID>;

	const datastore = new MemoryDatastore();
	const objectStore = new SerializingObjectStore<JSO, URI>(
		STANDARD_JSON_FILE_CODEC, datastore, HASHMARK_POSTFIXER
	);
	const defaultState = 0;
	const identityUpdate = 0;
	const updateFunction : AsyncUpdateFunction<S,U> = (s:S, u:U) => Promise.resolve(u + s);
	const updateMergeFunction : AsyncMergeUpdateFunction<U> = (a:U, b:U) => Promise.resolve(a + b);
	const commitStore = new MassagingObjectStore<C,JSO,URI>(validatingEncoder<C,JSO>(isCommit, "Commit"), objectStore);
	async function createCommit(commitInit:CommitInit<S,U,CommitID>) : Promise<Commit<S,U,CID>> {
		const sequenceNumber = 1 + await Promise.all(commitInit.parentIds.map(parentId =>
			commitStore.fetch(parentId).then(parentCommit => parentCommit.sequenceNumber)
		)).then( parentSequenceNumbers => {
			return parentSequenceNumbers.reduce((sn0, sn1) => Math.max(sn0, sn1), 0)
		});
		return {
			...commitInit,
			sequenceNumber,
		};
	}
	const commitManager = new BlobbyCommitManager<S,U,C,CID>({
		commitCreator: {
			createCommit
		},
		commitStore,
		defaultState,
		identityUpdate,
		updateMergeFunction,
		updateFunction,
	});

	async function generateTree(commitCount:number, minParentCount:number, maxParentCount:number, pickFrom:"beginning"|"end"|"random") : Promise<{
		allCommitIds: CID[],
		headCommitId: CID,
		expectedHeadState: S,
	}> {
		const commitIds : URI[] = [];
		function pick<T>(count:number, from:T[]) {
			if( from.length < count ) return from;
			if( pickFrom == "beginning" ) {
				return from.slice(0, count);
			} else if( pickFrom == "end" ) {
				return from.slice(from.length-count);
			} else {
				const shuffled = [...from].sort((_a,_b) => Math.random()-0.5);
				return shuffled.slice(0, count);
			}
		}
		let total = 0;
		let nextUpdate = 12;
		const nonParents = new Set<URI>();
		for( let i=0; i<commitCount; ++i ) {
			const update = nextUpdate++; // Avoid duplicate commits
			const parentIds = pick(Math.floor(minParentCount + Math.random()*(maxParentCount-minParentCount)), commitIds);
			const commitId = await commitManager.createCommit({
				level: 1,
				update,
				parentIds,
			});
			//console.log(`commits[${commitIds.length}] = ${commitId} with parents: ${parentIds.join(', ')}`);
			commitIds.push(commitId);
			for( const parentId of parentIds ) nonParents.delete(parentId);
			nonParents.add(commitId);
			total += update;
		}
		const finalCommitId = await commitManager.createCommit({
			level: 1,
			update: 0,
			parentIds: [...nonParents],
		});
		return {
			allCommitIds: commitIds,
			headCommitId: finalCommitId,
			expectedHeadState: total,
		}
	}




	// Create a bunch of commits that reference each other randomly
	// Create a merge commit
	// Ensure that the state of that merge is the sum of all the randomly-created commits

	Deno.test("generate tree returns something reasonable", async () => {
		const commitCount = 20;
		const minParentCount = 1;
		const maxParentCount = 3;
		const treeInfo = await generateTree(commitCount, minParentCount, maxParentCount, "random");
		assertEquals(treeInfo.allCommitIds.length, commitCount);
		const seenIds = new Set<URI>();
		for( const commitIndex in treeInfo.allCommitIds ) {
			const commitId = treeInfo.allCommitIds[commitIndex];
			if( seenIds.has(commitId) ) {
				throw new AssertionError("generateTree returned a tree with duplicate commit IDs: "+JSON.stringify(treeInfo.allCommitIds));
			}
			seenIds.add(commitId);

			const parentIds = await commitManager.fetchCommitParentIds(commitId);
			assert( parentIds.length >= Math.min(+commitIndex, minParentCount) );
			assert( parentIds.length <= maxParentCount );
		}
	})

	Deno.test("hasAncestor", async () => {
		const treeInfo = await generateTree(10, 1, 3, "random");
		assertEquals(await hasAncestor(treeInfo.headCommitId, treeInfo.headCommitId, commitManager), true);
		assertEquals(await hasAncestor(treeInfo.headCommitId, treeInfo.allCommitIds[0], commitManager), true);
		assertEquals(await hasAncestor(treeInfo.allCommitIds[0], treeInfo.allCommitIds[1], commitManager), false, `${treeInfo.allCommitIds[0]} should not have ${treeInfo.allCommitIds[1]} as an ancestor`);
		assertEquals(await hasAncestor(treeInfo.allCommitIds[0], treeInfo.headCommitId, commitManager), false, `${treeInfo.allCommitIds[0]} should not have ${treeInfo.headCommitId} as an ancestor`);
	});

	Deno.test("state resolution for whisk", async () => {
		const treeInfo = await generateTree(20, 1, 1, "beginning");
		const finalState = await commitManager.fetchCommitState(treeInfo.headCommitId);
		assertEquals(finalState, treeInfo.expectedHeadState);
	});

	Deno.test("state resolution for brush", async () => {
		const treeInfo = await generateTree(20, 0, 0, "beginning");
		const finalState = await commitManager.fetchCommitState(treeInfo.headCommitId);
		assertEquals(finalState, treeInfo.expectedHeadState);
	});

	Deno.test("state resolution for stick", async () => {
		const treeInfo = await generateTree(20, 1, 1, "end");
		const finalState = await commitManager.fetchCommitState(treeInfo.headCommitId);
		assertEquals(finalState, treeInfo.expectedHeadState);
	});

	Deno.test("state resolution for random tree", async () => {
		const treeInfo = await generateTree(20, 0, 3, "end");
		const finalState = await commitManager.fetchCommitState(treeInfo.headCommitId);
		assertEquals(finalState, treeInfo.expectedHeadState);
	});

	Deno.test("state resolution for randomer tree", async () => {
		const treeInfo = await generateTree(20, 0, 3, "random");
		const finalState = await commitManager.fetchCommitState(treeInfo.headCommitId);
		assertEquals(finalState, treeInfo.expectedHeadState);
	});
}

doTheTests();
