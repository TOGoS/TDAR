import Builder from 'https://deno.land/x/tdbuilder@0.2.0/Builder.ts';

const builder = new Builder({
	rules: {
		"test": {
			description: "Run all unit tests for P0-019",
			cmd: [Deno.execPath(),"test", "--allow-read=src", "src/sgutils-test"]
		}
	},
	logger: console
});
Deno.exit(await builder.processCommandLine(Deno.args));
