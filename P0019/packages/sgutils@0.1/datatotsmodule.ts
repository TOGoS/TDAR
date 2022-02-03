/**
 * Do you want to import some data using 'import'?
 * Well, this way you can generate a TypeScript/JavaScript module
 * that exports the content of a file as a string.
 * 
 * Maybe in the future Uint8Arrays for binary files will be an option, too.
 */

function *lines(text:string) {
	const lineRegex = /[^\n]*(\n|$)/g;
	let m;
	while( (m = lineRegex.exec(text)) != undefined && m[0].length > 0 ) {
		yield m[0];
	}
}

export function *textToTsModuleSource(text:string) {
	yield "const text =\n";
	let first = true;
	for( const line of lines(text) ) {
		if( !first ) {
			yield " +\n";
		} else {
			first = false;
		}
		yield "\t" + JSON.stringify(line);
	}
	yield ";\n";
	yield "export default text;\n";
}

import { assertEquals } from "https://deno.land/std@0.119.0/testing/asserts.ts";

Deno.test("asd", () => {
	assertEquals(
		[...textToTsModuleSource("foo\nbar\nbaz")].join(""),
		"const text =\n\t\"foo\\n\" +\n\t\"bar\\n\" +\n\t\"baz\";\nexport default text;\n"
	);
})
