import { Expression, FunctionApplication, literalValueExpression, uriToExpression } from './expressions.ts';
import { AnActiveResolver, TDARModule } from './activeresolver.ts';
import { CONCAT } from './basicfunctions.ts';
import { assertEquals, assertThrows } from "https://deno.land/std@0.119.0/testing/asserts.ts";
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

function concatExpression(...terms:(string|Expression)[]) : FunctionApplication {
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
		functionRef: CONCAT.functionRef,
		argumentExpressions: terms.map( t => typeof t == 'string' ? literalValueExpression(t) : t).map( t => ({
			classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
			name: "item",
			valueExpression: t
		}))
	};
}

const concatModule : TDARModule = {
	name: "concat",
	functions: [CONCAT]
}

Deno.test("resolve concat string", async () => {
	const resolver = new AnActiveResolver({
		datastore: new MemoryDatastore(),
		functionResultCache: new Map<string,string>(),
		modules: [concatModule],
	});
	assertEquals(await resolver.getString(`active:${CONCAT.functionRef}+item@data:,Hello,%20+item@data:,world!`), "Hello, world!");
	assertEquals(await resolver.getString(concatExpression("Hello, ", "world!")), "Hello, world!");
});

const goodAliasModule : TDARModule = {
	name: "good-aliases",
	functionAliases: {
		"concat": CONCAT.functionRef,
		"konkat": "concat"
	}
}

const badAliasModule : TDARModule = {
	name: "bad-aliases",
	functionAliases: {
		"foo": "bar",
		"bar": "baz",
		"baz": "foo",
	}
}

// Bad when applied over goodModule!
const conditionallyBadAliasModule : TDARModule = {
	name: "conditionally-bad-aliases",
	functionAliases: {
		"concat": "konkat",
	}
}

Deno.test("aliased concat works as expected", async () => {
	const resolver = new AnActiveResolver({
		datastore: new MemoryDatastore(),
		functionResultCache: new Map<string,string>(),
		modules: [concatModule, goodAliasModule],
	});
	assertEquals(await resolver.getString(concatExpression("foo", "bar")), "foobar");
});

Deno.test("load module with function alias loop fails", () => {
	const resolver = new AnActiveResolver({
		datastore: new MemoryDatastore(),
		functionResultCache: new Map<string,string>(),
	});
	assertThrows(() => resolver.loadModule(badAliasModule));
});

Deno.test("load module with function alias loop dependent on previous module fails", () => {
	const resolver = new AnActiveResolver({
		datastore: new MemoryDatastore(),
		functionResultCache: new Map<string,string>(),
		modules: [concatModule, goodAliasModule],
	});
	assertThrows(() => resolver.loadModule(conditionallyBadAliasModule), undefined, "concat = konkat = concat");
});

Deno.test("load module with missing terminals fails", () => {
	const resolver = new AnActiveResolver({
		datastore: new MemoryDatastore(),
		functionResultCache: new Map<string,string>(),
		modules: [],
	});
	assertThrows(() => resolver.loadModule(goodAliasModule), undefined, `${CONCAT.functionRef} = undefined`);
});

Deno.test("load module with missing terminals during construction fails", () => {
	assertThrows(() => new AnActiveResolver({
		datastore: new MemoryDatastore(),
		functionResultCache: new Map<string,string>(),
		modules: [goodAliasModule],
	}), undefined, `${CONCAT.functionRef} = undefined`);
});
