import Builder from 'https://deno.land/x/tdbuilder@0.3.0/Builder.ts';

let TEMP_DIR = Deno.env.get("TEMP");
if( TEMP_DIR == undefined ) {
	Deno.env.set("TEMP", TEMP_DIR = ".temp");
}

const builder = new Builder({
	rules: {
		"test": {
			description: "Run all unit tests for P0019",
			cmd: [Deno.execPath(), "test",
				"--import-map=./import-map.json",
				"--allow-env",
				"--allow-run",
				`--allow-read=src,${TEMP_DIR}`,
				`--allow-write=${TEMP_DIR}`,
				"src", "packages"
			],
		},
	},
	logger: console,
	defaultTargetNames: ["test"]
});
Deno.exit(await builder.processCommandLine(Deno.args));
