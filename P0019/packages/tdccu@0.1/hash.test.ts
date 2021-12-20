import { assertEquals } from "https://deno.land/std@0.113.0/testing/asserts.ts"
import { SHA1_ALGORITHM } from './hash.ts';

Deno.test("Hello SHA-1", () => {
	const testCases = [
		{ expectedUrn: "urn:sha1:3I42H3S6NNFQ2MSVX7XZKYAYSCX5QBYJ", input: "" },
		{ expectedUrn: "urn:sha1:SQ5HALIG6NCZTLXB7DNI56PXFFQDDVUZ", input: "Hello, world!" },
	]
	for( const testCase of testCases ) {
		const hasher = SHA1_ALGORITHM.createHasher();
		hasher.update(testCase.input);
		const hash = hasher.digest();
		const urn = SHA1_ALGORITHM.getUrn(hash);
		assertEquals(urn, testCase.expectedUrn);
	}
});
