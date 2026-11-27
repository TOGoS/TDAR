import readonlify from './readonlify.ts';

import { assertRejects, assertEquals } from "https://deno.land/std@0.118.0/testing/asserts.ts";


type FilePath = string;

function rewrite(file:FilePath) : Promise<void> {
   return Deno.writeTextFile(file, "foobar");
}

/**
 * Windows doesn't let us delete read-only files, which is dumb.
 * For our test cases, just clear the read-only bit.
*/
async function deleteTempFile(file:FilePath) : Promise<void> {
   try {
      await Deno.remove(file);
      return;
   } catch( _ ) {
      // Oh no we'll have to do something else.
   }

   const proc = Deno.run({
      cmd: ["attrib", "-R", file]
   });
   await proc.status();
   proc.close();

   // Hokay try again
   return Deno.remove(file);
}

// Windows: the +R attribute denies writes even to the owner, so we can
// assert the refusal directly.  POSIX: owner DAC usually still permits
// writes (and we may be root), so we assert the mode bits instead.
async function assertReadOnlynessVisible(file:FilePath) : Promise<void> {
   if( Deno.build.os == "windows" ) {
      await assertRejects(() => rewrite(file));
   } else {
      const stat = await Deno.stat(file);
      assertEquals((stat.mode! & 0o222) == 0, true, `write bits still set: mode ${stat.mode!.toString(8)}`);
   }
}

Deno.test("Make a file read-only", async () => {
   const theFile = await Deno.makeTempFile();
   try {
      await readonlify(theFile);
      await assertReadOnlynessVisible(theFile);
   } finally {
      await deleteTempFile(theFile);
   }
});

Deno.test("Make a file read-only TWICE", async () => {
   const theFile = await Deno.makeTempFile();
   try {
      await readonlify(theFile);
      await readonlify(theFile);
      await assertReadOnlynessVisible(theFile);
   } finally {
      await deleteTempFile(theFile);
   }
});
