
import {
	createDemoResolverFromEnv
} from './activetool.ts';
import {
	UnhandleableByThisImplementation
} from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';

import { assertEquals, assertStringIncludes, assertRejects } from "https://deno.land/std@0.119.0/testing/asserts.ts";

const BATIK_RASTERIZER_JAR = Deno.env.get("BATIK_RASTERIZER_JAR");
const JAVA_EXE = Deno.env.get("JAVA_EXE");


Deno.test({
	ignore: JAVA_EXE == undefined && BATIK_RASTERIZER_JAR == undefined,
	name: "Batik rasterization of builtin circle.svg",
	fn: async () => {
		const resolver = await createDemoResolverFromEnv(Deno.env);
		const rasterizedCircle = await resolver.resolve("builtin:rasterized-circle");
		console.log("Rasterized: "+JSON.stringify(rasterizedCircle));
	}
});

Deno.test({
	name: "Attempt to use Batik when required env vars not defined",
	fn: async () => {
		const resolver = await createDemoResolverFromEnv(new Map());
		assertRejects(
			() => resolver.resolve("builtin:rasterized-circle"),
			(error:Error) => {
				console.log(error.stack);
				assertEquals(error.name, "UnhandleableByThisImplementation");
				assertStringIncludes(error.message, "JAVA_EXE not set");
				assertStringIncludes(error.message, "BATIK_RASTERIZER_JAR not set");
			}
		);
	}
});
