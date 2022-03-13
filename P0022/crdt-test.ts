/// <reference lib="deno.ns"/>

export interface CRDT<S, U> {
	applyUpdate(state:S, update:U) : S;
	applyUpdates?(state:S, updates:U[]) : S;
	combineUpdates?(updates:U[]) : U;
	/** Provide a short (one line, as terse as reasonable) description for debugging purposes */
	getShortDescriptionOfState?(state:S) : string;
	/** Provide a short (one line, as terse as reasonable) description for debugging purposes */
	getShortDescriptionOfUpdate?(update:U) : string;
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

function shuffleInPlace<T>(list:T[]) : void {
	for( let i=0; i<list.length; ++i ) {
		const j = Math.floor(Math.random()*list.length);
		if( j < 0 ) throw new Error(`shuffleInPlace: generated a bad index: ${j}`)
		if( j >= list.length ) throw new Error(`shuffleInPlace: generated a bad index: ${j}`)
		if( i != j ) {
			const jItem = list[j];
			list[j] = list[i];
			list[i] = jItem;
		}
	}
}

function shuffle<T>(list:readonly T[]) : T[] {
	const newList : T[] = [...list];
	shuffleInPlace(newList);
	return newList;
}

import { assertEquals, assertThrows } from 'https://deno.land/std@0.119.0/testing/asserts.ts';

interface CRDTTestOptions {
	verbose?: boolean;
	iterationCount?: number;
	updatePermutationCount?: number;
}

export function testCrdt<S,U>(crdt:TestableCRDT<S,U>, opts:CRDTTestOptions={}) {

	const stateDbg = crdt.getShortDescriptionOfState ? crdt.getShortDescriptionOfState.bind(crdt) : (state:S) => state;
	const updateDbg : (u:U) => U|string = crdt.getShortDescriptionOfUpdate ? crdt.getShortDescriptionOfUpdate.bind(crdt) : (update:U) => update;

	const iterCount = opts.iterationCount ?? 10;
	const permCount = opts.updatePermutationCount ?? 10;

	let state = crdt.generateInitialState();
	for( let i=0; i<iterCount; ++i ) {
		if( opts.verbose ) console.log(`Iteration ${i+1}/${iterCount}; initial state:`, stateDbg(state));
		const updates = generateArray(50, () => crdt.generateUpdateForState(state));
		const newState = applyUpdates(crdt, state, updates);
		for( let j=0; j<permCount; ++j ) {
			const permutation = shuffle(updates);
			const newStateP = applyUpdates(crdt, state, permutation);
			if( opts.verbose ) console.log(
				`Iteration ${i+1}/${iterCount}, permutation ${j+1}/${permCount}:`,
				stateDbg(state),
				"updates:",
				permutation.map(u => updateDbg(u)),
				"result:", stateDbg(newStateP)
			);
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
