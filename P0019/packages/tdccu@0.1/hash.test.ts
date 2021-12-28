import { assertEquals } from "https://deno.land/std@0.113.0/testing/asserts.ts"
import { toUint8Array } from './_util/bufutil.ts';
import { HashAlgorithm, SHA1_ALGORITHM, BITPRINT_ALGORITHM } from './hash.ts';

function runHashTestCases(testCases: {expectedUrn:string, input:string|Uint8Array}[], algorithm:HashAlgorithm) {
	for( const testCase of testCases ) {
		const hasher = algorithm.createHasher();
		hasher.update(testCase.input);
		// Hasher says that digest() returns an ArrayBuffer,
		// but in practice it seems they (e.g. createHasher('sha1')) sometimes returns a Uint8Array.
		// So to make things simpler:
		const hash = toUint8Array(hasher.digest());
		const urn = algorithm.getUrn(toUint8Array(hash));
		assertEquals(urn, testCase.expectedUrn);
		const decodedUrn = algorithm.decodeUrn(urn);
		assertEquals(decodedUrn, hash);
	}

}

Deno.test("Hello SHA-1", () => {
	runHashTestCases([
		{ expectedUrn: "urn:sha1:3I42H3S6NNFQ2MSVX7XZKYAYSCX5QBYJ", input: "" },
		{ expectedUrn: "urn:sha1:SQ5HALIG6NCZTLXB7DNI56PXFFQDDVUZ", input: "Hello, world!" },
	], SHA1_ALGORITHM);
});

Deno.test("Hello Bitprint", () => {
	runHashTestCases( [
		{ expectedUrn: "urn:bitprint:3I42H3S6NNFQ2MSVX7XZKYAYSCX5QBYJ.LWPNACQDBZRYXW3VHJVCJ64QBZNGHOHHHZWCLNQ", input: "" },
		{ expectedUrn: "urn:bitprint:LOUTZHNQZ74T6UVVEHLUEDSD63W2E6CP.VK54ZIEEVTWNAUI5D5RDFIL37LX2IQNSTAXFKSA", input: "\0" },
		{ expectedUrn: "urn:bitprint:SQ5HALIG6NCZTLXB7DNI56PXFFQDDVUZ.276TET7NAXG7FVCDQWOENOX4VABJSZ4GBV7QATQ", input: "Hello, world!" },
		{ expectedUrn: "urn:bitprint:2LLKNSJ7PRQQKMUVWQW23UF7KQD4LSQU.ENWD6DSWR2DJ3VPXKXU7HNER6QFCUNP3FNI7B5I", input: "Hello, world!\n".repeat(500) },
		{ expectedUrn: "urn:bitprint:ORWD6TJINRJR4BS6RL3W4CWAQ2EDDRVU.L66Q4YVNAFWVS23X2HJIRA5ZJ7WXR3F26RSASFA", input: "A".repeat(1024) },
		{ expectedUrn: "urn:bitprint:UUHHSQPHQXN5X6EMYK6CD7IJ7BHZTE77.PZMRYHGY6LTBEH63ZWAHDORHSYTLO4LEFUIKHWY", input: "A".repeat(1025) },
	], BITPRINT_ALGORITHM);
});
