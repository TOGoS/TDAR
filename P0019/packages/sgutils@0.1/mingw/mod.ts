import {
	FilePath,
	moduleRelativePath
} from '../path.ts';

//// MinGW functions

interface MinGWCmdOpts {
	mingwDir: FilePath,
	doCmdSh?: FilePath,
	env?: {[k:string]: string};
}

/**
 * Given a command to run in MinGW,
 * returns a command that will run that command in a context
 * where .profile has been loaded, and
 * the specified (by opts.env) environment variables set.
 */
export function mingwCmd(cmd:string[], opts:MinGWCmdOpts ) {
	if( opts.mingwDir == undefined ) {
		throw new Error("MINGW_DIR not set");
	}
	const envArgs : string[] = [];
	const doCmdSh = toMingwPath(opts.doCmdSh ?? moduleRelativePath(import.meta.url, "docmd.sh"));
	for( const k in opts.env ) {
		envArgs.push(`${k}=${opts.env[k]}`);
	}

	return [`${opts.mingwDir}/usr/bin/env.exe`, ...envArgs, "MSYSTEM=MINGW64", doCmdSh, ...cmd];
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
