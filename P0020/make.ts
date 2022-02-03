import Builder, {BuildContext, BuildRule} from './src/sgp20-utils/deno/Builder.ts';
import Logger, {PrefixLogger, LevelFilteringLogger} from './src/sgp20-utils/deno/Logger.ts';
import * as cmdutil from 'SGP0019PACKAGES/sgutils@0.1/cmdutil.ts';

const DENO_EXE = Deno.execPath();

const logger = new PrefixLogger("P0020 builder:", console);

let verbosity = 100;
let concurrencyMode = "parallel";
let effectiveLogger : Logger = logger;

function buildFlags() : string[] {
	return [`--verbosity=${verbosity}`, `--${concurrencyMode}`];
}

function subBuildRule(dir:string, targetNames:string[] = []) : BuildRule {
	return {
		targetType: "phony",
		description: `Build sub-project '${dir}' ${targetNames.length > 0 ? `(targets ${targetNames.join(', ')}` : '(default targets)'}`,
		invoke(ctx:BuildContext) {
			return cmdutil.runCmdAndRequireSuccess({
				cmd: [DENO_EXE, "run", "--import-map=../../P0019/import-map.json", "--allow-all", "make.ts", ...buildFlags(), ...targetNames],
				cwd: dir
			}, ctx);
		}
	}
}

const buildRules : {[k:string]: BuildRule} = {
	"SG-P20-R": subBuildRule("SG-P20-R"),
	"SG-P20-S": subBuildRule("SG-P20-S"),
	"SG-P20-C": subBuildRule("SG-P20-C"),
	"fail": {
		targetType: "phony",
		description: "a build target that just fails, for testing purposes",
		invoke(_ctx:BuildContext) {
			throw new Error("FAAIL");
		}
	},
	"clean": {
		targetType: "phony",
		cmd: ["git","clean","-ffdx","."],
	}
};

const builder = new Builder({
	rules: buildRules,	
	logger,
	defaultTargetNames: ["SG-P20-R", "SG-P20-S", "SG-P20-C"],
	buildScriptName: "make.ts",
	concurrencyMode: "serial", // Don't really want all of these going at once; stderr would be very confusing!
});

if( import.meta.main ) {
	const buildParams = await builder.parseCommandLineArgs(Deno.args);
	verbosity = buildParams.verbosity;
	if( buildParams.concurrencyMode ) concurrencyMode = buildParams.concurrencyMode;
	effectiveLogger = new LevelFilteringLogger(logger, verbosity);
	effectiveLogger.log("Heyhey, I can use the configured logger before doing stuff!");
	const runPromise = builder.run(buildParams);
	effectiveLogger.log("Kicked off builder.  Now let's see what it does...");
	Deno.exit(await builder.runResultToCommandLineResult(runPromise));
}
