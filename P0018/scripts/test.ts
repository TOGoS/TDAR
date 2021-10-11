import {TestRunOptions,runAllSgtaTests} from "../src/sgtatool-test/deno/sgtatests.ts";

let opts : TestRunOptions = {
	sgtaCommandOptions: [],
	debugging: false,
};

for( let a in Deno.args ) {
	const arg = Deno.args[a];
	if( arg == "--trace" || arg == "--debug" || arg == "--verbose" ) {
		opts.sgtaCommandOptions.push(arg)
		opts.debugging = true;
	} else {
		console.error(`Unrecognized option: ${arg}`);
		Deno.exit(1);
	}
}

runAllSgtaTests(opts);
