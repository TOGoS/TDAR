//// Re-export Builder stuff

export * from "https://deno.land/x/tdbuilder@0.5.14/Builder.ts";
import Builder from "https://deno.land/x/tdbuilder@0.5.14/Builder.ts";

export default Builder;

//// Additional utilities

import { BuildContext, BuildFunction } from "https://deno.land/x/tdbuilder@0.5.14/Builder.ts"
import { runCmdAndRequireSuccess } from 'SGP0019PACKAGES/sgutils@0.1/cmdutil.ts';

export function requireEnvAsync(name:string, example?:string) : Promise<string> {
	const v = Deno.env.get(name);
	const p =
		v == undefined ?
		Promise.reject(new Error(`${name} not set${example ? `; e.g. "${example}"` : ''}`)) :
		Promise.resolve(v);
	p.catch( err => {
        // This catch block prevents unhandled rejection from killing the whole process
		console.warn(`Warning: ${err.message}; some targets might not be buildable`);
	})
	return p;
}

export type ResolveableList<T> = Promise<T[]>|(T|Promise<T>|Promise<T[]>)[];

export async function resolveList<T>(x:ResolveableList<T>) : Promise<T[]> {
	if( Array.isArray(x) ) {
		const result : T[] = [];
		for( const p of x ) {
			const g = await p;
			if( Array.isArray(g) ) {
				for( const h of g ) {
					result.push(h);
				}
			} else {
				result.push(g);
			}
		}
		return result;
	}
	return x;
}

/**
 * Return an BuildFunction that lazily resolves the provided argument list.
 * Useful when the argument list promise might fail, but you don't want that to
 * be a problem if the build function isn't actually called!
 */
export function cmdFunc(cmdish:ResolveableList<string>, runOpts:Omit<Deno.RunOptions,"cmd">={}) : BuildFunction {
	const resolvedCmd = muffle(resolveList(cmdish));
	return (ctx:BuildContext) => {
		return resolvedCmd.then(cmd => runCmdAndRequireSuccess({cmd, ...runOpts}, {logger: ctx.logger}));
	};
}

/** Prevent unhandled rejections from p from crashing the process */
export function muffle<V>(p:Promise<V>) : Promise<V> {
	p.catch((_e:Error) => {
		//console.warn(`Ignoring promise rejection: ${e.message}`);
	})
	return p;
}

/** p.then, but don't let unhandled rejection kill the process */
export function muffledThen<V,W>(p:Promise<V>, cb:(v:V)=>W|Promise<W>) : Promise<W> {
    return muffle(p.then(cb));
}
