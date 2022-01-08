import { Expression, uriToExpression } from './expressions.ts';
import { AnActiveResolver } from './activeresolver.ts';
import { CONCAT } from './basicfunctions.ts';
import { assertEquals } from "https://deno.land/std@0.119.0/testing/asserts.ts";
import MemoryDatastore from 'SGP0019PACKAGES/tdccu@0.1/MemoryDatastore.ts';

Deno.test("parse active URI with no arguments", () => {
	assertEquals({
		classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
		functionRef: "http://example.com/Function/Foo",
		argumentExpressions: []
	} as Expression, uriToExpression("active:http://example.com/Function/Foo"));
});

Deno.test("parse active URI with one argument", () => {
	assertEquals({
		classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
		functionRef: "http://example.com/Function/Foo",
		argumentExpressions: [
			{
				classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
				name: "xyz",
				valueExpression: {
					classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
					literalValue: "Hello, world!"
				}
			}
		]
	} as Expression, uriToExpression("active:http://example.com/Function/Foo+xyz@data:,Hello,%20world!"));
});

Deno.test("resolve trivial string", async () => {
	const resolver = new AnActiveResolver({
		datastore: new MemoryDatastore(),
		functionResultCache: new Map<string,string>(),
	});
	assertEquals(await resolver.getString(await resolver.resolve("data:,Hello,%20world!")), "Hello, world!");
});

Deno.test("resolve concat string", async () => {
	const resolver = new AnActiveResolver({
		datastore: new MemoryDatastore(),
		functionResultCache: new Map<string,string>(),
	});
	resolver.prependFunctionImplementation(CONCAT.functionRef, CONCAT.implementation);
	assertEquals(await resolver.getString(await resolver.resolve(`active:${CONCAT.functionRef}+item@data:,Hello,%20+item@data:,world!`)), "Hello, world!");
});
