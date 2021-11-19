let targetNames : string[] = []
let selfName = "test.ts";

for( const arg of Deno.args ) {
	if( !arg.startsWith("-") ) {
		targetNames.push(arg);
	} else {
		console.error(`${selfName}: Error: Unrecognized argument: ${arg}`);
		Deno.exit(1);
	}
}

function prettyCmdArg(arg:string) : string {
	if( /^[A-Za-z0-9_\+\-\.]+$/.exec(arg) ) {
		return arg;
	} else {
		return `"${arg.replaceAll('\\','\\\\').replaceAll('"','\"')}"`;
	}
}

function prettyCmd(cmd:string[]) : string {
	return cmd.map(prettyCmdArg).join(' ');
}

function runProc(cmd:string[]) : Promise<void> {
	return Deno.run({cmd}).status().then(status => {
		if( status.code == 0 ) return;
		return Promise.reject(`${prettyCmd(cmd)} failed with status ${status.code}`);
	});
}


for( const targetName of targetNames ) {
	if( targetName == "test" ) {
		await runProc([Deno.execPath(), "test", "--allow-read=src", "src/sgutils-test"]);
	} else {
		console.error(`${selfName}: Error: Unrecognized garget: ${targetName}`);
		Deno.exit(1);
	}
}
if( targetNames.length == 0 ) {
	console.error(`${selfName}: Warning: No targets specified`);
}
