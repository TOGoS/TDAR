// deno-lint-ignore-file no-explicit-any
import {BuildContext, BuildError} from './Builder.ts';

export function prettyCmdArg(arg:any) : string {
	arg = ""+arg;
	if( /^[A-Za-z0-9_\+\-\.]+$/.exec(arg) ) {
		return arg;
	} else {
		return `"${arg.replaceAll('\\','\\\\').replaceAll('"','\"')}"`;
	}
}

export function prettyCmd(cmd:any[]) : string {
	return cmd.map(prettyCmdArg).join(' ');
}

export async function runCmdAndRequireSuccess(opts:Deno.RunOptions, ctx:BuildContext) : Promise<void> {
	const additionalInfos : string[] = [];
	if( opts.cwd ) additionalInfos.push(`cwd: ${prettyCmdArg(opts.cwd)}`);
	if( opts.env ) additionalInfos.push("custom env");
	const cmdInfoStr = "`"+prettyCmd(opts.cmd)+"`" + (additionalInfos.length == 0 ? "" : " (" + additionalInfos.join(", ") + ")");
	ctx.logger.log(`Running ${cmdInfoStr}...`);
	let status : Deno.ProcessStatus;
	try {
		const proc = await Deno.run(opts);
		status = await proc.status();
		proc.close();
	} catch( e ) {
		const message = e.message || ""+e;
		throw new BuildError(`Failed to run command: ${cmdInfoStr}: ${message}`, ctx.buildRuleTrace);
	}
	if( !status.success ) {
		throw new BuildError(`${cmdInfoStr} exited with status ${status.code}`, ctx.buildRuleTrace);
	}	
}
