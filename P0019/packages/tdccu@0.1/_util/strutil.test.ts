import { leftPad } from './strutil.ts';
import { assertEquals } from "https://deno.land/std@0.118.0/testing/asserts.ts";

Deno.test("left pad", () => {
	assertEquals(leftPad("foobar", 10), "    foobar");
	assertEquals(leftPad("foobar", 6), "foobar");
	assertEquals(leftPad("foobar", 3), "foobar");

	assertEquals(leftPad("foobar", 10, ".-"), ".-.-foobar");
	assertEquals(leftPad("foobar", 9, ".-"), ".-.foobar");
	assertEquals(leftPad("foobar", 9, ".-;-.-;-.-;-.-;"), ".-;foobar");
});
