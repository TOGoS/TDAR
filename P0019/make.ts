import Builder, { BuildContext } from 'https://deno.land/x/tdbuilder@0.5.14/Builder.ts';
import Logger from 'https://deno.land/x/tdbuilder@0.5.14/Logger.ts'

// This should probably just go in the library lol
export class PrefixLogger implements Logger {
	public constructor(protected prefix: string, protected parent:Logger) {}

	// deno-lint-ignore no-explicit-any
	public log(thing:any, ...stuff:any[]) {
		this.parent.log(this.prefix, thing, ...stuff);	
	}
	// deno-lint-ignore no-explicit-any
	public warn(thing:any, ...stuff:any[]) {
		this.parent.warn(this.prefix, thing, ...stuff);
	}
	// deno-lint-ignore no-explicit-any
	public error(thing:any, ...stuff:any[]) {
		this.parent.error(this.prefix, thing, ...stuff);
	}
}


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
		"dump-local-storage": {
			description: "Print local storage contents to the console",
			invoke() : Promise<void> {
				console.log(localStorage);
				//for( const key in localStorage ) {
				//	console.log(`${key}: ${localStorage.getItem(key)}`);
				//}
				return Promise.resolve();
			}
		},
		"run-web-server": {
			description: "Run a N2R web server that can resolve active: and hash-based URNs",
			async invoke(ctx:BuildContext) : Promise<void> {
				const at = await import("SGP0019PACKAGES/sgutils@0.1/activetool.ts");
				return at.buildRules["run-web-server"].invoke(ctx);
			}
		},
	},
	buildScriptName: "make.ts",
	logger: new PrefixLogger("P0019 builder:", console),
	defaultTargetNames: ["test", "generated-source"]
});

if( import.meta.main ) {
	Deno.exit(await builder.processCommandLine(Deno.args));
}
