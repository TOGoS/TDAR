import { Crank, decodeCrank, CRANK_CODEC } from './Crank.ts';
import { assertEquals } from 'https://deno.land/std@0.119.0/testing/asserts.ts';

interface ValueCodec<V, ENCODED> {
	encode(value:V) : ENCODED;
	decode(data:ENCODED) : V;
}

Deno.test("parsecrank", () => {
	assertEquals(
		decodeCrank(new TextEncoder().encode("foo;bar=baz;baz=quux;flim Jonas Brothers")),
		{
			typeString: "foo",
			params: new Map([
				["bar", "baz"],
				["baz", "quux"],
				["flim", "true"],
			]),
			payload: new TextEncoder().encode("Jonas Brothers")
		}
	);
});

function testCodecItemRt<D,E>(codec:ValueCodec<D,E>, item:D) {
	assertEquals(
		codec.decode(codec.encode(item)),
		item
	);
}

Deno.test("crank round-trip", () => {
	testCodecItemRt(CRANK_CODEC, {
		typeString: "foo",
		params: new Map([
			["bar", "baz"],
			["baz", "quux"],
			["flim", "true"],
		]),
		payload: new TextEncoder().encode("Jonas Brothers")
	});
})

function generateRandomBytes(minLength:number, maxLength:number) : Uint8Array {
	const targetLength = minLength + Math.floor(Math.random() * (maxLength+1-minLength));
	const buffer = new Uint8Array(targetLength);
	for( let i=0; i<targetLength; ++i ) {
		buffer[i] = Math.floor(Math.random() * 256);
	}
	return buffer;
}

function generateRandomString(minLength:number, maxLength:number) : string {
	const targetLength = minLength + Math.floor(Math.random() * (maxLength+1-minLength));
	const charCodes = [];
	for( let i=0; i<targetLength; ++i ) {
		charCodes[i] = Math.floor(Math.random() * 1024);
	}
	return String.fromCharCode(...charCodes);
}

function generateRandomCrank() : Crank {
	const paramCount = Math.floor(Math.random() * 6);
	const params = new Map();
	for( let i=0; i<paramCount; ++i ) {
		params.set(generateRandomString(1,5), generateRandomString(1,20));
	}
	return {
		typeString: generateRandomString(1,20),
		params,
		payload: Math.random() < 0.25 ? new Uint8Array(0) : generateRandomBytes(1,128),
	}
}

Deno.test("crank round-trip random cranks", () => {
	for( let i=0; i<20; ++i ) {
		testCodecItemRt(CRANK_CODEC, generateRandomCrank());
	}
});
