import MemoryDatastore from 'SGP0019PACKAGES/tdccu@0.1/MemoryDatastore.ts';
import {
	createDemoResolverFromEnv
} from './activetool.ts';
import {
	isSha1UrnExpression
} from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

import { assertEquals, assert, assertStringIncludes, assertRejects } from "https://deno.land/std@0.119.0/testing/asserts.ts";

const BATIK_RASTERIZER_JAR = Deno.env.get("BATIK_RASTERIZER_JAR");
const JAVA_EXE = Deno.env.get("JAVA_EXE");
const TEMP_DIR = Deno.env.get("TEMP") ?? ".temp";

//console.log(`JAVA_EXE = ${JAVA_EXE}`);
//console.log(`BATIK_RASTERIZER_JAR = ${BATIK_RASTERIZER_JAR}`);

const ccouchEnv = new Map<string,string|undefined>();
ccouchEnv.set("ccouch_repo_name", "demo_repo");
ccouchEnv.set("ccouch_repo_dir", TEMP_DIR+"/.ccouch");
ccouchEnv.set("ccouch_store_sector", "tdar-test");
const batikEnv = new Map<string,string|undefined>(ccouchEnv);
batikEnv.set("BATIK_RASTERIZER_JAR", BATIK_RASTERIZER_JAR);
batikEnv.set("JAVA_EXE", JAVA_EXE);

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
		const resolver = await createDemoResolverFromEnv(batikEnv, makeResolverOpts());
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
