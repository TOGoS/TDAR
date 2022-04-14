/// <reference lib="deno.ns"/>

import Vector3D from './Vector3D.ts';
import { fromScale, fromTranslation, fromXyzAxisAngle, invert, IDENTITY, multiply, multiplyVector } from './matrix3dutil.ts';
import { assertEquals } from 'https://deno.land/std@0.119.0/testing/asserts.ts';

function randInt(min:number, max:number) : number {
	return min + Math.floor(Math.random() * (max-min));
}
function randSign() : number {
	return Math.random() < 0.5 ? +1 : -1;
}
function generateList<T>(count:number, generator:()=>T) {
	const result : T[] = [];
	while( result.length < count ) {
		result.push(generator());
	}
	return result;
}

// deno-lint-ignore no-explicit-any
function roundComponents<T extends any>(v:T, fraction=1) : T {
	// deno-lint-ignore no-explicit-any
	const result : any = {};
	for( const k in v ) {
		const num = v[k]
		result[k] = (typeof num == 'number') ? Math.round(num * fraction) / fraction : v[k]
		if( result[k] == 0 ) result[k] = 0; // Don't need no negative zeroes lmao
	}
	return result as T;
}

Deno.test("matrix inversion", () => {
	const someMatrices = generateList(100, () => [
		fromTranslation({x:randInt(-10,10), y:randInt(-10,10), z:-randInt(-10,10)}),
		fromScale(randSign()*2**randInt(0,10)),
		fromXyzAxisAngle(1, 0, 0, randInt(-4,+4)*Math.PI/2),
	].reduce(multiply));

	for( const someMatrix of someMatrices ) {
		const inverse = invert(someMatrix);
		const product = multiply(someMatrix, inverse);
		assertEquals(roundComponents(product), IDENTITY);

		for( const someVector of generateList(5, () => ({x: randInt(-10, 10), y: randInt(-10, 10), z: randInt(-10, 10)})) ) {
			const transformed = multiplyVector(someMatrix, someVector);
			const untransformed = roundComponents(multiplyVector(inverse, transformed));
			assertEquals(someVector, untransformed);
		}
	}
});
