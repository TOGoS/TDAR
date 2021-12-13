import Builder, {BuildContext, BuildRule} from './src/sgp20-utils/deno/Builder.ts';
import Logger, {PrefixLogger, NULL_LOGGER} from './src/sgp20-utils/deno/Logger.ts';
import * as cmdutil from 'SGP0019PACKAGES/sgutils@0.1/cmdutil.ts';

const DENO_EXE = Deno.execPath();

const logger = new PrefixLogger("P0020 builder:", console);

function verbosityFlags(ctxLogger:Logger) : string[] {
	return ctxLogger == logger ? ["-v"] : ctxLogger == NULL_LOGGER ? ["-q"] : [];
}

function subBuildRule(dir:string, targetNames:string[] = []) : BuildRule {
	return {
		targetType: "phony",
		invoke(ctx:BuildContext) {
			return cmdutil.runCmdAndRequireSuccess({
				cmd: [DENO_EXE, "run", "--import-map=../../P0019/import-map.json","--allow-all", "make.ts", ...verbosityFlags(ctx.logger), ...targetNames],
				cwd: dir
			}, ctx);
		}
	}
}

const buildRules : {[k:string]: BuildRule} = {
	"SG-P20-R": subBuildRule("SG-P20-R"),
	"fail": {
		targetType: "phony",
		invoke(_ctx:BuildContext) {
			throw new Error("FAAIL");
		}
	},
	"SG-P20-S": subBuildRule("SG-P20-S"),
};

const builder = new Builder({
	rules: buildRules,	
	logger,
	defaultTargetNames: ["SG-P20-R", "SG-P20-S"]
});

builder.processCommandLine(Deno.args).then(Deno.exit);
