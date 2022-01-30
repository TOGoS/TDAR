import { FilePath } from '../path.ts';

//// MinGW functions

interface MinGWCmdOpts {
	mingwDir: FilePath,
	doCmdSh: FilePath,
	env?: {[k:string]: string};
}

interface EnvLike {
	get(key: string): string | undefined;
}

// Usually ctx is a BuildContext but in this case I don't care
type Maker = (dir:FilePath, targetNames:string[], ctx:unknown) => Promise<void>;

/**
 * Given a command to run in MinGW,
 * returns a command that will run that command in a context
 * where .profile has been loaded, and
 * the specified (by opts.env) environment variables set.
 */
export function mingwCmd(cmd:string[], opts:MinGWCmdOpts ) {
	const envArgs : string[] = [];
	for( const k in opts.env ) {
		envArgs.push(`${k}=${opts.env[k]}`);
	}

	return [`${opts.mingwDir}/usr/bin/env.exe`, ...envArgs, "MSYSTEM=MINGW64", opts.doCmdSh, ...cmd];
}

export function toMingwPath(path:FilePath) {
	// Do we need to s#C:/#/c/# ? Not sure.  Seems to work without that.
	return path.replaceAll("\\","/");
}

/**
 * MinGW needs paths to be in a certain format or it won't understand them.
 * This function will take a path (absolute or relative to pwd)
 * and translate it to an absolute path that should be understood
 * by programs within MinGW.
 */
export function toMingwAbolutePath(path:FilePath) : Promise<string> {
	return Deno.realPath(path).then(toMingwPath);
}

export function mingwOptsFromEnv(env:EnvLike, opts:{mingwDir?:string, doCmdSh?:string}={}) : MinGWCmdOpts {
	const mingwDir = opts.mingwDir ?? env.get("MINGW_DIR");
	const doCmdSh  = opts.doCmdSh ?? env.get("MINGW_DOCMD_SH");
	if( mingwDir == undefined ) {
		throw new Error("MINGW_DIR not set");
	}
	if( doCmdSh == undefined ) {
		throw new Error("MINGW_DOCMD_SH not set");
	}
	return {
		mingwDir,
		doCmdSh,
	}
}

export const DOCMD_SH_TEXT =
	"#!/usr/bin/bash\n" +
	"\n" +
	"# This is here so you can use it to launch commands in MinGW\n" +
	"# as an alternative to `/usr/bin/bash -l -c \"command goes here\"\n" +
	"\n" +
	". /etc/profile\n" +
	"\n" +
	"exec \"$@\"\n";

export function mingwMaker(opts:Omit<Deno.RunOptions,"cmd">&MinGWCmdOpts) : Maker {
	const cmdutilPromise = import("../cmdutil.ts");
	cmdutilPromise.then(mod => {
		// Don't care if the result never gets used
		console.log("mingw/mod.ts: cmdutil finished loading yuk yuk");
		mod.prettyCmd;
	});
	return async (dir:FilePath, targetNames:string[], _ctx:unknown) => {
		const cmdutil = await cmdutilPromise;
		const mingwizedDir = await toMingwAbolutePath(dir);
		const cmd = mingwCmd(["make","-C",mingwizedDir,...targetNames], opts);
		console.log("mingwMaker: About to run "+cmdutil.prettyCmd(cmd));
		return cmdutil.runCmdAndRequireSuccess({
			cmd,
			...opts
		})
	}
}
