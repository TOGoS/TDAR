// Usage: checkdeps <target> <dependency> <dependency> ...
// Exit  0 if target should be rebuilt
// Exit 10 if target is newer than any dependency.
// Dependencies may be files or directories.
// Target mtim is compared to latest mtime of any depenency or contained file/directory
// So you can `if errorlevel 10 goto target_done` or whatever

const EXIT_CODE_TARGET_OLD = 0;
const EXIT_CODE_TARGET_OK = 10;

const selfName = "checkdeps.ts"; // Or something

if( Deno.args.length < 1 ) {
	console.error(`${selfName}: Error: No target specified`);
	Deno.exit(1);
}

async function latestMtime(path:string, returnInfinityIfGtThis:number) : Promise<number> {
	const rootStat = await Deno.stat(path);
	let latest = rootStat.mtime?.getTime() ?? -Infinity;
	if( latest > returnInfinityIfGtThis ) return Infinity;
	let dp = Promise.resolve();
	if( rootStat.isDirectory ) {
		for await( const entry of Deno.readDir(path) ) {
			if( entry.name == "." || entry.name == ".." ) {
				console.info(`${selfName}: Info: Deno.readDir results include '${entry.name}'`);
				continue;
			}
			dp = dp.then(() => latestMtime(path + "/" + entry.name, returnInfinityIfGtThis)).then(mt => {
				latest = Math.max(latest, mt);
			});
		}
	}
	await dp;
	return latest;
}

const target = Deno.args[0];
const targetMtime = await Deno.stat(target).then(s => {
	const mt = s.mtime;
	if( mt ) return mt.getTime();
	throw new Error(`No mtime returned in stat from '${target}'`);
}, e => {
	if( e.name == 'NotFound' ) {
		return -Infinity;
	} else {
		throw e;
	}
});
if( targetMtime === -Infinity ) {
	console.log(`${selfName}: Warning: Failed to determine mtime for '${target}'; assuming -Infinity`);
}
for( let i=1; i<Deno.args.length; ++i ) {
	const dep = Deno.args[i];
	if( await latestMtime(dep, targetMtime) >= targetMtime ) {
		Deno.exit(EXIT_CODE_TARGET_OLD);
	}
}
Deno.exit(EXIT_CODE_TARGET_OK)
