/// <reference lib="deno.ns"/>

export interface CRDT<S, U> {
	applyUpdate(state:S, update:U) : S;
	applyUpdates?(state:S, updates:U[]) : S;
	combineUpdates?(updates:U[]) : U;
}

export interface TestableCRDT<S, U> extends CRDT<S, U> {
	readonly defaultState : S;
	generateInitialState() : S;
	generateUpdateForState(state:S) : U;
}

function generateArray<T>(count:number, generator:() => T) : T[] {
	const arr : T[] = [];
	for( let i=0; i<count; ++i ) arr.push(generator());
	return arr;
}

function applyUpdates<S,U>(crdt:CRDT<S,U>, s:S, updates:U[]) : S {
	for( const up of updates ) s = crdt.applyUpdate(s, up);
	return s;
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
		const updates = generateArray(50, () => crdt.generateUpdateForState(state));
		const newState = applyUpdates(crdt, state, updates);
		for( let j=0; j<10; ++j ) {
			const permutation = shuffle(updates);
			const newStateP = applyUpdates(crdt, state, permutation);
			//console.log("state:", state, "updates:", permutation, "new state:", newStateP);
			assertEquals(newState, newStateP);
		}
		state = newState;
	}
}

function generateRandomInt() : number {
	return Math.floor((Math.random() - 0.5) * 100);
}

function numericCrdt(f:(a:number, b:number) => number) {
	return {
		applyUpdate: f,
		defaultState: 0,
		generateInitialState: generateRandomInt,
		generateUpdateForState: generateRandomInt,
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
