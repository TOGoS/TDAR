import { assertEquals, assert } from "https://deno.land/std@0.119.0/testing/asserts.ts";

function delay(ms:number) {
   return new Promise((resolve) => {
      setTimeout(resolve, ms);
   });
}

async function delayAnd(into:string[]) {
   try {
      into.push("a");
      await delay(500);
   } finally {
      into.push("b");
      await delay(500);
      into.push("c");
   }
}

Deno.test("await in finally block", async () => {
   const log:string[] = [];
   await delayAnd(log);
   log.push("d");
   assertEquals(log, ["a","b","c","d"]);
});

Deno.test("Promise#finally can delay", () => {
   const log:string[] = [];
   return Promise.resolve().then(() => {
      log.push("a");
   }).then(() => delay(500)).finally(() => {
      log.push("b");
      return delay(500).then(() => {
         log.push("c");
      })
   }).then(() => {
      log.push("d");
   }).then(() => {
      assertEquals(log, ["a","b","c","d"]);
   });
});

import LazyPromise from './LazyPromise.ts';

Deno.test("finally on lazy promise", () => {
   const lp = new LazyPromise<void>((_resolve,reject) => {
      reject("Reindeer");
   });

   let finallyFinished = false;

   return lp.finally(() => {
      return new Promise<void>((resolve,_reject) => {
         setTimeout(() => {
            finallyFinished = true;
            resolve();
         }, 20);
      })
   }).catch((error) => {
      assert(finallyFinished);
      assertEquals(error, "Reindeer");
   });
});

Deno.test("LazyPromise#lazyThen doesn't trigger anything", () => {
   let triggered = false;

   const _lp = new LazyPromise<number>((resolve) => {
      triggered = true;
      resolve(5);
   }).lazyThen(value => {
      return value+1;
   });

   return delay(5).then(() => {
      assert( !triggered );
   });
});
