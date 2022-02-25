/// <reference lib="deno.ns"/>

export interface CRDT<S, U> {
	combineUpdates?(updates:U[]) : U;
	applyUpdates(state:S, updates:U[]) : S;
}

export interface TestableCRDT<S, U> extends CRDT<S, U> {
	generateInitialState() : S
	generateUpdatesForState(state:S, count:number) : U[];
}

function generateArray<T>(count:number, generator:() => T) : T[] {
	const arr : T[] = [];
	for( let i=0; i<count; ++i ) arr.push(generator());
	return arr;
}

// Or just list.sort(() => random() - 0.5) lmao
function shuffle<T>(list:T[]) : T[] {
	const newList = [];
	for( const i of list ) newList.push(i);
	for( let i=0; i<list.length; ++i ) {
		const j = Math.floor(Math.random()*list.length);
		const jItem = list[j];
		list[j] = list[i];
		list[i] = jItem;
	}
	return newList;
}

import { assertEquals, assertThrows } from 'https://deno.land/std@0.119.0/testing/asserts.ts';

export function testCrdt(crdt:TestableCRDT<unknown,unknown>) {
	let state = crdt.generateInitialState();
	for( let i=0; i<10; ++i ) {
		const noUpdateState = crdt.applyUpdates(state, []);
		assertEquals(state, noUpdateState);

		const updates = crdt.generateUpdatesForState(state, 50);
		const newState = crdt.applyUpdates(state, updates);
		for( let j=0; j<10; ++j ) {
			const permutation = shuffle(updates);
			const newStateP = crdt.applyUpdates(state, permutation);
			console.log("state:", state, "updates:", permutation, "new state:", newStateP);
			assertEquals(newState, newStateP);
		}
		state = newState;
	}
}

const additionCrdt : TestableCRDT<number, number> = {
	applyUpdates(state:number, updates:number[]) : number {
		for( const update of updates ) state += update;
		return state;
	},

	generateInitialState() {
		return Math.floor((Math.random() - 0.5) * 100);
	},

	generateUpdatesForState(_s:number, count:number) : number[] {
		return generateArray(count, () => Math.floor((Math.random() - 0.5) * 100));
	}
}

function numericCrdt(f:(a:number, b:number) => number) {
	return {
		applyUpdates(state:number, updates:number[]) : number {
			for( const update of updates ) state = f(state, update);
			return state;
		},
	
		generateInitialState() {
			return Math.floor((Math.random() - 0.5) * 100);
		},
	
		generateUpdatesForState(_s:number, count:number) : number[] {
			return generateArray(count, () => Math.floor((Math.random() - 0.5) * 100));
		}
	}
}

Deno.test("ignoring updates makes a valid CRDT", () => {
	testCrdt(numericCrdt((s,_u) => s));
});

Deno.test("addition makes a valid CRDT", () => {
	testCrdt(numericCrdt((s,u) => s+u));
});

Deno.test("max makes a valid CRDT", () => {
	testCrdt(numericCrdt(Math.max));
});

Deno.test("replacement is NOT a valid CRDT", () => {
	assertThrows(() => testCrdt(numericCrdt((_s,u) => u)));
});
