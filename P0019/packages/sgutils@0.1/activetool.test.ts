import MemoryDatastore from 'SGP0019PACKAGES/tdccu@0.1/MemoryDatastore.ts';
import {
	createDemoResolverFromEnv
} from './activetool.ts';
import {
	isSha1UrnExpression,
	literalValueExpression,
	filePathToExpression,
	uriToFilePath,
} from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

import { assertEquals, assert, assertStringIncludes, assertRejects } from "https://deno.land/std@0.119.0/testing/asserts.ts";

const BATIK_RASTERIZER_JAR = Deno.env.get("BATIK_RASTERIZER_JAR");
const SYNTHGENERATE_EXE = Deno.env.get("SYNTHGENERATE_EXE");
const OPENSCAD_CLI_EXE = Deno.env.get("OPENSCAD_CLI_EXE");
const JAVA_EXE = Deno.env.get("JAVA_EXE");
const TEMP_DIR = Deno.env.get("TEMP") ?? ".temp";

//console.log(`JAVA_EXE = ${JAVA_EXE}`);
//console.log(`BATIK_RASTERIZER_JAR = ${BATIK_RASTERIZER_JAR}`);

const ccouchEnv = new Map<string,string|undefined>();
ccouchEnv.set("ccouch_repo_name", "demo_repo");
ccouchEnv.set("ccouch_repo_dir", TEMP_DIR+"/.ccouch");
ccouchEnv.set("ccouch_store_sector", "tdar-test");
const appsEnv = new Map<string,string|undefined>(ccouchEnv);
appsEnv.set("BATIK_RASTERIZER_JAR", BATIK_RASTERIZER_JAR);
appsEnv.set("JAVA_EXE", JAVA_EXE);
appsEnv.set("SYNTHGENERATE_EXE", SYNTHGENERATE_EXE);
appsEnv.set("OPENSCAD_CLI_EXE", OPENSCAD_CLI_EXE);


function makeResolverOpts() {
	return {
		functionResultCache: new Map(),
		datastore: new MemoryDatastore(),
		logger: console,
	}
};

Deno.test({
	ignore: JAVA_EXE == undefined && BATIK_RASTERIZER_JAR == undefined,
	name: "Batik rasterization of builtin circle.svg",
	fn: async () => {
		const resolver = await createDemoResolverFromEnv(appsEnv, makeResolverOpts());
		const rasterizedCircle = await resolver.resolve("builtin:rasterized-circle");
		assert(isSha1UrnExpression(rasterizedCircle));
		await resolver.join();
	}
});

Deno.test({
	name: "Attempt to use Batik when required env vars not defined",
	fn: async () => {
		const resolver = await createDemoResolverFromEnv(ccouchEnv, makeResolverOpts());
		await assertRejects(
			() => resolver.resolve("builtin:rasterized-circle"),
			(error:Error) => {
				//console.log(error.stack);
				//UnhandleableByThisImplementation
				assertEquals(error.name, "UnhandleableByThisImplementation");
				assertStringIncludes(error.message, "JAVA_EXE not set");
				assertStringIncludes(error.message, "BATIK_RASTERIZER_JAR not set");
			}
		);
		await resolver.join();
	}
});

function splitPath(path:string, defaultDir=".") : {dir:string, name:string} {
	const li = path.lastIndexOf('/');
	if( li == -1 ) {
		return {dir: defaultDir, name: path};
	} else {
		return {dir: path.substr(0,li), name: path.substr(li+1)};
	}
}

function sgPath(rel:string) {
	const selfPath = uriToFilePath(import.meta.url);
	if( selfPath == undefined ) throw new Error("Can't determine self path");
	return splitPath(selfPath).dir+"/../../../"+rel;
}

const SIMPLEOSC_XML_PATH = sgPath("P0002/Devices/SimpleOsc.xml");

Deno.test({
	name: "SynthGenerate",
	ignore: SYNTHGENERATE_EXE == undefined,
	fn: async() => {
		const resolverOpts = makeResolverOpts();
		const resolver = await createDemoResolverFromEnv(appsEnv, resolverOpts);
		const resolved = await resolver.resolve({
			classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
			functionRef: "http://ns.nuke24.net/SynthGen2100/Functions/SynthGenerate",
			argumentExpressions: [
				{
					classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
					name: "input",
					//valueExpression: uriToExpression("urn:bitprint:IUO5IRYE5W6X6D4FY3XN33MMCP2A5ULR.S6TICGMSVGOTAG77M6E6LRXNX4VAQ2F7QIWIJNI"),
					valueExpression: filePathToExpression(SIMPLEOSC_XML_PATH),
				},
				{
					classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
					name: "output-format",
					valueExpression: literalValueExpression("tef"),
				}
			]
		});
		assert(isSha1UrnExpression(resolved));
		/*
		const blob = await resolver.getBlob(resolved);
		for await( const chunk of blob.getChunkIterable() ) {
			await Deno.stdout.write(chunk);
		}
		*/
	}
});

Deno.test({
	name: "OpenSCADExport OFF ($fn=20)",
	ignore: OPENSCAD_CLI_EXE == undefined,
	fn: async() => {
		const resolverOpts = makeResolverOpts();
		const resolver = await createDemoResolverFromEnv(appsEnv, resolverOpts);
		const resolved = await resolver.resolve({
			classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
			functionRef: "http://ns.nuke24.net/SynthGen2100/Functions/OpenSCADExport",
			argumentExpressions: [
				{
					classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
					name: "input",
					valueExpression: literalValueExpression("the_diam = 10;\nsphere(r=the_diam);\n"),
				},
				{
					classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
					name: "defines/$fn;type=number",
					valueExpression: literalValueExpression("20"), // TDAR doesn't yet know how to store numbers lmao
				},
				{
					classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
					name: "defines/the_diam;type=number",
					valueExpression: literalValueExpression("7"), // TDAR doesn't yet know how to store numbers lmao
				},
				{
					classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
					name: "output-format",
					valueExpression: literalValueExpression("off"),
				}
			]
		});
		assert(isSha1UrnExpression(resolved));
		//await resolver.checkOutFile(resolved, "openscad-output.off");
	}
});

Deno.test({
	name: "OpenSCADExport ASCII STL ($fn=default)",
	ignore: OPENSCAD_CLI_EXE == undefined,
	fn: async() => {
		const resolverOpts = makeResolverOpts();
		const resolver = await createDemoResolverFromEnv(appsEnv, resolverOpts);
		const resolved = await resolver.resolve({
			classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
			functionRef: "http://ns.nuke24.net/SynthGen2100/Functions/OpenSCADExport",
			argumentExpressions: [
				{
					classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
					name: "input",
					valueExpression: literalValueExpression("the_diam = 10;\nsphere(r=the_diam);\n"),
				},
				{
					classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
					name: "defines/the_diam;type=number",
					valueExpression: literalValueExpression("7"), // TDAR doesn't yet know how to store numbers lmao
				},
				{
					classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
					name: "output-format",
					valueExpression: literalValueExpression("asciistl"),
				}
			]
		});
		assert(isSha1UrnExpression(resolved));
		//await resolver.checkOutFile(resolved, "openscad-output.stl");
	}
});
