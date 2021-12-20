import Builder from 'https://deno.land/x/tdbuilder@0.3.0/Builder.ts';

const builder = new Builder({
	rules: {
		"test": {
			description: "Run all unit tests for P0019",
			cmd: [Deno.execPath(), "test",
				"--allow-read=src,.temp",
				"--allow-write=.temp",
				"src", "packages"
			]
		},
	},
	logger: console,
	defaultTargetNames: ["test"]
});
Deno.exit(await builder.processCommandLine(Deno.args));
