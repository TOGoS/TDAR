import LazyPromise from './LazyPromise.ts';

export function doCmd(cmd:string[]) : Promise<Deno.ProcessStatus> {
	const proc = Deno.run({cmd, stdout:"null", stderr:"null"});
   return proc.status().finally( () => { proc.close(); } )
}

export function getEnvLazyAsync(name:string) {
   return new LazyPromise<string>((resolve,reject) => {
      try {
         const value = Deno.env.get(name);
         if( value == undefined ) reject(new Error(`${name} is not set`));
         else resolve(value);
      } catch( err ) {
         reject(err);
      }
   });
}
