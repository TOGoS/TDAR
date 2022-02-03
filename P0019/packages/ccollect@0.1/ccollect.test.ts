import { CCollector } from "./CCollector.ts";
import { assert, assertEquals } from "https://deno.land/std@0.113.0/testing/asserts.ts"
import uriToFilePath from './_uritofilepath.ts';
import { dirname } from './_pathutil.ts';

const selfDir = dirname(uriToFilePath(import.meta.url));
function localPath(p:string) {
	return selfDir + "/" + p;
}

const testProj1Dir = localPath("test-data/example-cpp-project-1/cpp");
const testProj2Dir = localPath("test-data/example-cpp-project-2/cpp");
const testProj3Dir = localPath("test-data/example-cpp-project-3/cpp");

Deno.test("stuff gets collected", async () => {
	const ccollector = new CCollector();
	ccollector.onNotFound = "ignore";
	ccollector.addIncludeDir({dir: testProj1Dir, collectAssociatedCpps: true});
	ccollector.addIncludeDir({dir: testProj2Dir, collectAssociatedCpps: false});
	ccollector.addRoot(testProj3Dir, "testproj3.cpp");

	const stuff = await ccollector.collect();
	assert( stuff.length > 0 );

	let foundE1MainHpp = false;
	let foundE1MainCpp = false;
	let foundE1UtilHpp = false;
	let foundE1UtilCpp = false;
	let foundE2MainHpp = false;
	let foundE2MainCpp = false;
	for( const thing of stuff ) {
		//console.info("Collected", thing);
		switch( thing.targetFile.relativePath ) {
		case "e1/main.hpp":
			assertEquals(thing.targetFile.fullPath, testProj1Dir + "/" + thing.targetFile.relativePath);
			assertEquals(thing.targetFile.dir, testProj1Dir);
			assertEquals(thing.disposition, "header");
			foundE1MainHpp = true;
			break;
		case "e1/main.cpp":
			assertEquals(thing.targetFile.fullPath, testProj1Dir + "/" + thing.targetFile.relativePath);
			assertEquals(thing.targetFile.dir, testProj1Dir);
			assertEquals(thing.disposition, "source");
			foundE1MainCpp = true;
			break;
		case "e1/util.hpp":
			assertEquals(thing.targetFile.fullPath, testProj1Dir + "/" + thing.targetFile.relativePath);
			assertEquals(thing.targetFile.dir, testProj1Dir);
			assertEquals(thing.disposition, "header");
			foundE1UtilHpp = true;
			break;
		case "e1/util.cpp":
			assertEquals(thing.targetFile.fullPath, testProj1Dir + "/" + thing.targetFile.relativePath);
			assertEquals(thing.targetFile.dir, testProj1Dir);
			assertEquals(thing.disposition, "source");
			foundE1UtilCpp = true;
			break;
		case "e2/main.hpp":
			assertEquals(thing.targetFile.fullPath, testProj2Dir + "/" + thing.targetFile.relativePath);
			assertEquals(thing.targetFile.dir, testProj2Dir);
			assertEquals(thing.disposition, "header");
			foundE2MainHpp = true;
			break;
		case "e2/main.cpp":
			assertEquals(thing.targetFile.fullPath, testProj2Dir + "/" + thing.targetFile.relativePath);
			assertEquals(thing.targetFile.dir, testProj2Dir);
			assertEquals(thing.disposition, "source");
			foundE2MainCpp = true;
			break;
	
		}
	}

	assert(  foundE1MainHpp, "shoud have found e1/main.hpp" );
	assert( !foundE1MainCpp, "shoud have found e1/main.cpp" ); // Because doesn't exist lol
	assert(  foundE1UtilHpp, "shoud have found e1/util.hpp" ); // Requires #include "util.hpp" from main.hpp to be followed
	assert(  foundE1UtilCpp, "shoud have found e1/util.cpp" );
	assert(  foundE2MainHpp, "shoud have found e2/main.hpp" );
	assert( !foundE2MainCpp, "shoud NOT have found e2/main.cpp" ); // Because include dir 2 configured not to look for associated source files

})
