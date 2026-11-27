import { assert, assertEquals, assertNotEquals } from "https://deno.land/std@0.119.0/testing/asserts.ts";
import { exists } from "https://deno.land/std@0.119.0/fs/mod.ts"
import { SHA1_ALGORITHM } from './hash.ts';
import { store } from './fsrepo.ts';
import { from as blobLikeFrom } from 'SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts';
// Naughty importing of _module from another project!
import { removeFile } from 'SGP0019PACKAGES/fsaction@0.1/_util/readonlify.ts';

const testRepoPath = `${Deno.env.get("TEMP") ?? ".temp"}/test-repo`;

function canDo(pd:Deno.PermissionDescriptor) : Promise<boolean> {
	return Deno.permissions.query(pd).then(status => status.state == "granted");
}

async function canUseRepo(path:string) : Promise<boolean> {
	return await canDo({
		name: "read", path
	}) && await canDo({
		name: "write", path
	});
}

const ignoreRepoTest = !await canUseRepo(testRepoPath);
if( ignoreRepoTest ) {
	console.warn(`Skipping repo tests.  Maybe --allow-read and --allow-write to '${testRepoPath}'`);
}

Deno.test({ name: "hello world gets stored", ignore: ignoreRepoTest, fn: async () => {
	const expectedFile1 = `${testRepoPath}/data/sector1/SQ/SQ5HALIG6NCZTLXB7DNI56PXFFQDDVUZ`;
	const expectedFile2 = `${testRepoPath}/data/sector2/SQ/SQ5HALIG6NCZTLXB7DNI56PXFFQDDVUZ`;

	await Promise.all(
		[expectedFile1, expectedFile2].map(fn => {
			return removeFile(fn).catch( (err : Error) => {
				return err instanceof Deno.errors.NotFound ? undefined : Promise.reject(err);
			});
		})
	);

	assert( !await exists(expectedFile1), `Expected ${expectedFile1} to NOT exist` );
	assert( !await exists(expectedFile2), `Expected ${expectedFile2} to NOT exist` );

	const stored1 = await store(blobLikeFrom("Hello, world!"), {
		repoDir: testRepoPath,
		sector: "sector1",
		hashAlgorithm: SHA1_ALGORITHM
	});
	assertEquals(stored1.urn, "urn:sha1:SQ5HALIG6NCZTLXB7DNI56PXFFQDDVUZ");

	assert(  await exists(expectedFile1), `Expected ${expectedFile1} to exist` );
	assert( !await exists(expectedFile2), `Expected ${expectedFile2} to NOT exist` );

	const stored2 = await store(blobLikeFrom("Hello, world!"), {
		repoDir: testRepoPath,
		sector: "sector2",
		hashAlgorithm: SHA1_ALGORITHM,
	});

	assertEquals(stored2.urn, "urn:sha1:SQ5HALIG6NCZTLXB7DNI56PXFFQDDVUZ");
	assertNotEquals(stored1.file, stored2.file);

	assert(  await exists(expectedFile1), `Expected ${expectedFile1} to exist` );
	assert(  await exists(expectedFile2), `Expected ${expectedFile2} to exist` );
}});
