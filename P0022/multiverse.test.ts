/// <reference lib="deno.ns"/>

import { assertEquals } from 'https://deno.land/std@0.119.0/testing/asserts.ts';
import { multiverseActorUpdate } from './multiverse.ts';

Deno.test("multiverse actor update when canonical commit acceptable", () => {
	const actions = multiverseActorUpdate({
		canonicalCommitId: 123,
		canonicalCommitIsAcceptable: true,
		latestAcceptableCommitId: 345,
	});
	assertEquals(actions, []);
});

Deno.test("multiverse actor update when canonical commit not acceptable", () => {
	const actions = multiverseActorUpdate({
		canonicalCommitId: 123,
		canonicalCommitIsAcceptable: false,
		latestAcceptableCommitId: 345,
	});
	assertEquals(actions, [
		{
			actionName: "post-merge-commit",
			parentIds: [123, 345]
		}
	]);
});
