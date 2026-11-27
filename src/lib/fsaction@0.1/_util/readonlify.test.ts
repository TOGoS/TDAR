import readonlify from './readonlify.ts';

import { assertRejects } from "https://deno.land/std@0.118.0/testing/asserts.ts";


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

Deno.test("Make a file read-only", async () => {
   const theFile = await Deno.makeTempFile();
   try {
      await readonlify(theFile);
      await assertRejects(() => rewrite(theFile));
   } finally {
      await deleteTempFile(theFile);
   }
});

Deno.test("Make a file read-only TWICE", async () => {
   const theFile = await Deno.makeTempFile();
   try {
      await readonlify(theFile);
      await readonlify(theFile);
      await assertRejects(() => rewrite(theFile));
   } finally {
      await deleteTempFile(theFile);
   }
});
