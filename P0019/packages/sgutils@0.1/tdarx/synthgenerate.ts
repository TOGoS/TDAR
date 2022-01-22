import { EnvLike, FilePath, ModuleOptions } from './types.ts';
import { getProgramVersion } from '../cmdutil.ts';
import { FSAction } from 'SGP0019PACKAGES/fsaction@0.1/actions.ts';

type SynthGenerateOutputFormatName = "am"|"tef";

export interface SynthGenerateCommandOpts {
	cmd: string[],
}

export class SynthGenerateCommand {
	#synthgenerateCmd : string[];

	constructor(opts:SynthGenerateCommandOpts) {
		this.#synthgenerateCmd = opts.cmd;
	}

	getVersionString() : Promise<string> {
		return getProgramVersion([...this.#synthgenerateCmd, "--version"], /^(synthgenerate-[^\s]+)$/, "synthgenerate");
	}

	getConversionAction(xmlPath:FilePath, outputFormat:string, tefPath:FilePath) : FSAction {
		return {
			classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/RunCommand",
			argv: [...this.#synthgenerateCmd, xmlPath, `--output-format=${outputFormat}`, '-o', tefPath]
		}
	}
}


import {
	Expression,
	filePathToExpression,
} from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

import {
	ActiveContext, ActiveFunctionImplementation,
	NamedSimplifiedValueExpression,
	TDARModule,
	UnhandleableByThisImplementation,
} from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';

function makeSynthGenerateFunction(
	synthGenerate:SynthGenerateCommand,
	fsActionRunner:(act:FSAction) => Promise<void>,
) : ActiveFunctionImplementation {
	return async (args:NamedSimplifiedValueExpression[], ctx:ActiveContext) : Promise<Expression> => {
		let inputFile : FilePath|undefined;
		//let pluginName : string|undefined;
		let outputFormat : string|undefined;
		for( const arg of args ) {
			if( arg.name == "input" ) {
				inputFile = await ctx.resolver.getFile(arg.valueExpression);
			} else if( arg.name == "output-format" ) {
				outputFormat = await ctx.resolver.getString(arg.valueExpression);
			//} else if( arg.name == "plugin-name" ) {
			//	pluginName = await ctx.resolver.getString(arg.valueExpression);
			} else {
				throw new Error(`Unrecognized synthgenerate argument: ${arg.name}`);
			}
		}
		if( inputFile == undefined ) {
			throw new Error("'input' parameter not specified");
		}
		if( outputFormat == undefined ) {
			throw new Error("'outputFormat' parameter not specified");
		}

		const outputFile = await ctx.resolver.makeTempFile();
		await fsActionRunner(synthGenerate.getConversionAction(inputFile, outputFormat, outputFile));
		return filePathToExpression(outputFile);
	}
}

export const SYNTHGENERATE_FUNCREF = "http://ns.nuke24.net/SynthGen2100/Functions/SynthGenerate";

export async function makeSynthGenerateTdarModule(
	synthGenerate:SynthGenerateCommand,
	fsActionRunner:(act:FSAction) => Promise<void>,
) : Promise<TDARModule> {
	const versionString = await synthGenerate.getVersionString();
	const versionedFuncName = "http://ns.nuke24.net/SynthGen2100/Functions/SynthGenerate/"+versionString;
	return {
		functionAliases: {
			[SYNTHGENERATE_FUNCREF]: versionedFuncName,
		},
		functions: [
			{
				functionRef: versionedFuncName,
				implementation: makeSynthGenerateFunction(synthGenerate, fsActionRunner)
			}
		]
	};
}

export function makeTdarModuleFromEnvironment(
	env: EnvLike,
	opts: ModuleOptions,
) : Promise<TDARModule> {
	const synthGenerateExe = env.get("SYNTHGENERATE_EXE");

	if( synthGenerateExe ) {
		const cmd = new SynthGenerateCommand({cmd: [synthGenerateExe]});
		return makeSynthGenerateTdarModule(cmd, opts.actionRunner)
	} else {
		return Promise.resolve({
			functions: [
				{
					functionRef: SYNTHGENERATE_FUNCREF,
					implementation: () => {
						return Promise.reject(
							new UnhandleableByThisImplementation(
								"SYNTHGENERATE_EXE not set"
							)
						);
					}
				}
			]
		});
	}
}
