// deno-lint-ignore-file no-explicit-any

type LogFunction = (...stuff:any[]) => void;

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

export async function runCmdAndRequireSuccess(opts:Deno.RunOptions, logger:LogFunction=()=>{}) : Promise<void> {
	const additionalInfos : string[] = [];
	if( opts.cwd ) additionalInfos.push(`cwd: ${prettyCmdArg(opts.cwd)}`);
	if( opts.env ) additionalInfos.push("custom env");
	const cmdInfoStr = "`"+prettyCmd(opts.cmd)+"`" + (additionalInfos.length == 0 ? "" : " (" + additionalInfos.join(", ") + ")");
	logger(`Running ${cmdInfoStr}...`);
	let status : Deno.ProcessStatus;
	try {
		const proc = await Deno.run(opts);
		status = await proc.status();
		proc.close();
	} catch( e ) {
		const message = e.message || ""+e;
		throw new Error(`Failed to run command: ${cmdInfoStr}: ${message}`);
	}
	if( !status.success ) {
		throw new Error(`${cmdInfoStr} exited with status ${status.code}`);
	}	
}
