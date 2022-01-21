import { EnvLike, ModuleOptions } from './types.ts';
import { TDARModule, mergeModules } from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';
import * as batik from './batik.ts';
import * as synthgenerate from './synthgenerate.ts';

export function makeTdarModuleFromEnvironment(env:EnvLike, modOpts:ModuleOptions)
	: Promise<TDARModule>
{
	const modProms = [
		batik.makeTdarModuleFromEnvironment(env, modOpts),
		synthgenerate.makeTdarModuleFromEnvironment(env, modOpts),
	];
	return Promise.all(modProms).then(mergeModules);
}
