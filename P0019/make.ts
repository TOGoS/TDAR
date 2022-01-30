import Builder, { BuildContext } from 'https://deno.land/x/tdbuilder@0.5.10/Builder.ts';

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
				`--allow-read=src,packages,${TEMP_DIR},../P0002/Devices`, // TODO: Reference by x-git-object: instead
				`--allow-write=${TEMP_DIR}`,
				"src", "packages"
			],
		},
		"packages/sgutils@0.1/build/VCVPluginTemplate/Makefile.text.ts": {
			targetType: "file",
			prereqs: ["packages/sgutils@0.1/build/VCVPluginTemplate/Makefile", "packages/sgutils@0.1/datatotsmodule.ts"],
			async invoke(ctx:BuildContext) : Promise<void> {
				const makefileText = await Deno.readTextFile(ctx.prereqNames[0]);
				const dataToTsModule = await import("./packages/sgutils@0.1/datatotsmodule.ts");
				const makefileTextTs = [...dataToTsModule.textToTsModuleSource(makefileText)].join("");
				await Deno.writeTextFile(ctx.targetName, makefileTextTs);
			}
		},
		"generated-source": {
			targetType: "phony",
			prereqs: ["packages/sgutils@0.1/build/VCVPluginTemplate/Makefile.text.ts"],
		},
		"clear-local-storage": {
			invoke() : Promise<void> {
				localStorage.clear();
				return Promise.resolve();
			}
		},
		"run-web-server": {
			async invoke(ctx:BuildContext) : Promise<void> {
				const at = await import("SGP0019PACKAGES/sgutils@0.1/activetool.ts");
				return at.buildRules["run-web-server"].invoke(ctx);
			}
		},
	},
	logger: console,
	defaultTargetNames: ["test", "generated-source"]
});

if( import.meta.main ) {
	Deno.exit(await builder.processCommandLine(Deno.args));
}
