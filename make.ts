import Builder, { BuildContext, BuildRule } from 'https://deno.land/x/tdbuilder@0.5.14/Builder.ts';
import { runCmdAndRequireSuccess } from 'SGP0019PACKAGES/sgutils@0.1/cmdutil.ts';

const buildRules : {[name:string]: BuildRule} = {
	"run-deno-tests": {
		description:
			"Run all self-contained unit tests that can be run using Deno\n" +
			"with no dependencies on external commands",
		invoke: (_ctx) => runCmdAndRequireSuccess({
			cwd: "P0019",
			// TODO: It'd be nice if this information didn't have to be duplicated here!
			cmd: [Deno.execPath(), "run", "--import-map=./import-map.json", "--allow-all","--location=https://p0019.synthgen.nuke24.net/","make.ts","test"]
		})
	},
};

if( import.meta.main ) {
	const builder = new Builder({
		rules: buildRules,
		globalPrerequisiteNames: ["make.ts"],
		defaultTargetNames: Object.keys(buildRules).filter(targetName => /\/install$/.exec(targetName) != null),
	});
	
	Deno.exit(await builder.processCommandLine(Deno.args));
}
