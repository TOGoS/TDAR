// deno-lint-ignore-file no-explicit-any

import { readAll } from 'https://deno.land/std@0.119.0/streams/conversion.ts';

interface Logger {
	log(message:string, ...stuff:any[]) : void;
}

export function prettyCmdArg(arg:any) : string {
	arg = ""+arg;
	if( /^[A-Za-z0-9_\+\-\.]+$/.exec(arg) ) {
		return arg;
	} else {
		return `"${arg.replaceAll('\\','\\\\').replaceAll('"','\"')}"`;
	}
}

export function prettyCmd(cmd:readonly any[]) : string {
	return cmd.map(prettyCmdArg).join(' ');
}

export async function runCmdAndRequireSuccess(opts:Deno.RunOptions, otherOpts:{logger?: Logger}={}) : Promise<void> {
	const additionalInfos : string[] = [];
	if( opts.cwd ) additionalInfos.push(`cwd: ${prettyCmdArg(opts.cwd)}`);
	if( opts.env ) additionalInfos.push("custom env");
	const cmdInfoStr = "`"+prettyCmd(opts.cmd)+"`" + (additionalInfos.length == 0 ? "" : " (" + additionalInfos.join(", ") + ")");
	if(otherOpts.logger) otherOpts.logger.log(`Running ${cmdInfoStr}...`);
	let status : Deno.ProcessStatus;
	let proc;
	try {
		proc = await Deno.run(opts);
		status = await proc.status();
	} catch( e ) {
		const message = e.message || ""+e;
		throw new Error(`Failed to run command: ${cmdInfoStr}: ${message}`);
	} finally {
		if( proc != undefined ) proc.close();
	}
	if( !status.success ) {
		throw new Error(`${cmdInfoStr} exited with status ${status.code}`);
	}	
}

export async function getProgramVersion(argv:string[], regex:RegExp, programName:string) : Promise<string> {
	const proc = Deno.run({
		cmd: argv,
		stdin: "null",
		stdout: "piped",
		stderr: "null",
	});
	try {
		const verStr = new TextDecoder().decode(await readAll(proc.stdout!)).trim();
		const status = await proc.status();
		if( status.code != 0 ) {
			throw new Error(`Failed to get ${programName} version; \`${prettyCmd(argv)}\` exited with status ${status.code}`);
		}
		const m = regex.exec(verStr);
		if( !m || !m[1] ) {
			throw new Error(`Failed to parse ${programName} version from output of \`${prettyCmd(argv)}\`: ${verStr.length > 80 ? verStr.substring(0,77)+"..." : verStr}`);
		}
		return m[1];
	} finally {
		proc.stdout?.close();
		proc.close();
	}
}
