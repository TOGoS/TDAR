import { CCollector } from "./ccollect.ts";
import { assert, assertEquals } from "https://deno.land/std@0.113.0/testing/asserts.ts"

Deno.test("stuff gets collected", async () => {
	const ccollector = new CCollector();
	ccollector.onNotFound = "ignore";
	ccollector.addIncludeDir({dir: "../P0018/src/sgtatool-libs/cpp", collectAssociatedCpps: true});
	ccollector.addRoot("../P0018/src/sgtatool/cpp", "sg2100/sgtatool.cpp");

	const stuff = await ccollector.collect();
	assert( stuff.length > 0 );

	let foundSsprintf = false;
	for( const thing of stuff ) {
		if( thing.targetFile.relativePath == "sg2100/util/ssprintf.hpp" ) {
			foundSsprintf = true;
			assertEquals(thing.targetFile.fullPath, "../P0018/src/sgtatool-libs/cpp/sg2100/util/ssprintf.hpp");
			assertEquals(thing.targetFile.dir, "../P0018/src/sgtatool-libs/cpp");
			assertEquals(thing.disposition, "header");
		}
	}

	assert( foundSsprintf );
})
