import { assertEquals } from "https://deno.land/std@0.119.0/testing/asserts.ts"
import BlobLike1, { from as blobLikeFrom, toUint8Array, toUint8ArrayAsync } from './BlobLike1.ts';

Deno.test("Blob to BlobLike works as expected", async () => {
	const blob = new Blob([
		"foo ",
		"bar ",
		"baz"
	]);
	const blobLike:BlobLike1 = blobLikeFrom(blob);

	const chunks : string[] = [];
	const textDecoder = new TextDecoder();
	for await( const part of blobLike.getChunkIterable() ) {
		chunks.push(textDecoder.decode(part));
	}
	
	assertEquals(chunks.join(""), "foo bar baz");

	assertEquals(new TextDecoder().decode(await toUint8ArrayAsync(blobLike)), "foo bar baz");
});

Deno.test("toUint8Array", () => {
	const blobLike = blobLikeFrom("foo bar baz");
	assertEquals(new TextDecoder().decode(toUint8Array(blobLike)), "foo bar baz");
});
