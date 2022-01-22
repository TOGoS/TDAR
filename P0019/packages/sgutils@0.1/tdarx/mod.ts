import { EnvLike, ModuleOptions } from './types.ts';
import { TDARModule, mergeModules } from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';
import * as batik from './batik.ts';
import * as synthgenerate from './synthgenerate.ts';
import * as openscad from './openscad.ts';

export function makeTdarModuleFromEnvironment(env:EnvLike, modOpts:ModuleOptions)
	: Promise<TDARModule>
{
	// Lazy loaded modules might be nice!
	const modProms = [
		batik.makeTdarModuleFromEnvironment(env, modOpts),
		synthgenerate.makeTdarModuleFromEnvironment(env, modOpts),
		openscad.makeTdarModuleFromEnvironment(env, modOpts),
	];
	return Promise.all(modProms).then(mergeModules);
}
