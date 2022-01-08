import { makeDataUri } from './expressions.ts';
import { assertEquals } from "https://deno.land/std@0.119.0/testing/asserts.ts";
import { from as blobLikeFrom } from 'SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts';

Deno.test("make a data URI from empty string", () => {
	assertEquals(makeDataUri(""), "data:,");
});

Deno.test("make a data URI from all-word-characters string", () => {
	assertEquals(makeDataUri("fooBAR123"), "data:,fooBAR123");
});

Deno.test("make a data URI from string with spaces", () => {
	assertEquals(makeDataUri("foo BAR\t123"), "data:,foo%20BAR%09123");
});

Deno.test("make a data URI from BlobLike of zeroes", () => {
	const blob = blobLikeFrom(new Uint8Array(5))

	assertEquals(makeDataUri(blob), "data:,%00%00%00%00%00");
});

Deno.test("make a data URI from ArrayBuffer of zeroes", () => {
	const blob = blobLikeFrom(new ArrayBuffer(5))

	assertEquals(makeDataUri(blob), "data:,%00%00%00%00%00");
});
