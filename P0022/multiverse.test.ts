/// <reference lib="deno.ns"/>

import { assertEquals } from 'https://deno.land/std@0.119.0/testing/asserts.ts';
import { multiverseActorUpdate } from './multiverse.ts';

Deno.test("multiverse actor update when canonical commit acceptable", () => {
	const actions = multiverseActorUpdate({
		canonicalCommitId: 123,
		canonicalCommitIsAcceptable: true,
		latestAcceptableCommitId: 345,
	}, 123);
	assertEquals(actions, []);
});

Deno.test("multiverse actor update when canonical commit not acceptable", () => {
	const actions = multiverseActorUpdate({
		canonicalCommitId: 123,
		canonicalCommitIsAcceptable: false,
		latestAcceptableCommitId: 345,
	}, 123);
	assertEquals(actions, [
		{
			actionName: "post-merge-commit",
			level: 123,
			parentIds: [123, 345]
		}
	]);
});

import { Commit, isCommit } from './Commit.ts';
import { URI } from 'SGP0019PACKAGES/tdtypes@0.1/synx.ts'
import { MemoryDatastore } from 'SGP0019PACKAGES/tdccu@0.1/MemoryDatastore.ts';
import { SerializingObjectStore, JSO, STANDARD_JSON_FILE_CODEC, HASHMARK_POSTFIXER, validatingEncoder, MassagingObjectStore } from './SerializingObjectStore.ts';
import { AsyncUpdateFunction, AsyncMergeUpdateFunction, BlobbyCommitManager, CommitInit } from './BlobbyCommitManager.ts';
import { MultiverseUpdater, COMMIT_LEVELS } from './multiverse.ts';

function doMultiverseUpdaterTests() {
	type CID = URI;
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
	async function createCommit(commitInit:CommitInit<S,U,CID>) : Promise<Commit<S,U,CID>> {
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

	Deno.test("lone multiverse updater acts proper", async () => {
		const multiverseUpdater = new MultiverseUpdater({
			commitManager,
			commitPoster: {
				enqueueUpdate(_ci) {
					// Don't need to actually send commits anywhere for this test
				}
			},
			commitLevel: COMMIT_LEVELS.RAW_UPDATE,
		});
		const stateVar = multiverseUpdater.statePromiseVariable;

		const incomingCommit1 = await commitManager.createCommit({
			level: 1,
			parentIds: [],
			update: 3
		});
		const incomingCommit2 = await commitManager.createCommit({
			level: 1,
			parentIds: [incomingCommit1.id],
			update: 5
		});
		const incomingCommit3 = await commitManager.createCommit({
			level: 1,
			parentIds: [incomingCommit2.id],
			update: 11
		});


		multiverseUpdater.multiverseStateVariable.addEventListener("change", () => {
			console.log("Multiverse state:", multiverseUpdater.multiverseStateVariable.value);
		});
		stateVar.addEventListener("change", async () => {
			console.log("State promise updated...");
			console.log("State value:", await stateVar.value);
		});

		multiverseUpdater.enqueueIncomingCommit(incomingCommit1);
		await multiverseUpdater.updatesAppliedPromise;
		assertEquals( await stateVar.value, 3 );

		multiverseUpdater.enqueueIncomingCommit(incomingCommit2);
		await multiverseUpdater.updatesAppliedPromise;
		assertEquals( await stateVar.value, 8 );

		multiverseUpdater.enqueueUpdate(7);
		// Should be applied on top of latest incoming commit
		await multiverseUpdater.updatesAppliedPromise;
		assertEquals( await stateVar.value, 15 );
		
		multiverseUpdater.enqueueIncomingCommit(incomingCommit3);
		// Updater should merge our '7' update onto the '19' commit to get 26
		await multiverseUpdater.updatesAppliedPromise;
		assertEquals( await stateVar.value, 26 );
	});
}

doMultiverseUpdaterTests();
