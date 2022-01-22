import { FilePath, EnvLike, ModuleOptions } from './types.ts';
import { getProgramVersion } from '../cmdutil.ts';
import { FSAction } from 'SGP0019PACKAGES/fsaction@0.1/actions.ts';
import {
	ActiveContext,
	ActiveFunctionImplementation,
	NamedSimplifiedValueExpression,
	TDARModule,
	UnhandleableByThisImplementation,
} from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';
import { Expression, filePathToExpression } from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

//// OpenSCAD Expressions

interface SourceTextOpenSCADExpression {
	classRef: "http://ns.nuke24.net/OpenSCAD/Expression/SourceText",
	sourceText: string,
}

type OpenSCADExpression = SourceTextOpenSCADExpression;

function toOpenScadSource(v:string|number|OpenSCADExpression) : string {
	if( typeof(v) == "string" || typeof(v) == "number" ) return JSON.stringify(v);

	return v.sourceText;
}

////

export interface OpenSCADCommandOpts {
	cmd: string[],
}

export type OpenSCADDefineValue = string|number|OpenSCADExpression;

export interface OpenSCADOptions {
	outputFormat?: string;
	outputFile: FilePath|"-";
	defines?: Record<string, OpenSCADDefineValue>;
}

function promiseAllObjectValues<T>(obj:Record<string, Promise<T>>) : Promise<Record<string,T>> {
	let allDone = Promise.resolve({});
	const result : Record<string,T> = {};
	for( const k in obj ) {
		const vProm = obj[k];
		allDone = allDone.then(() => vProm).then(v => {
			result[k] = v;
			return result;
		});
	}
	return allDone;
}

class OpenSCADCommand {
	protected openenScadCmd : string[];

	constructor(opts:OpenSCADCommandOpts) {
		this.openenScadCmd = opts.cmd;
	}

	getConversionAction(scadFile:FilePath, options:OpenSCADOptions) : FSAction {
		const argv = [...this.openenScadCmd];
		if( options.defines ) for( const k in options.defines ) {
			argv.push("-D");
			argv.push(`${k}=${toOpenScadSource(options.defines[k])}`);
		}
		if( options.outputFormat ) argv.push(`--export-format=${options.outputFormat}`);
		argv.push("-o", options.outputFile);
		argv.push(scadFile);
		return {
			classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/SerialFSAction",
			components: [
				{
					classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/RunCommand",
					argv: argv,
				},
				{
					classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/AssertFileInfo",
					targetPath: options.outputFile,
					targetRequirements: {
						isFile: true,
						minimumSizeBytes: 1,
					}
				}
			]
		} 
	}

	getVersionString() : Promise<string> {
		return getProgramVersion([...this.openenScadCmd, "--version"], /OpenSCAD version (.*)/, "OpenSCAD");
	}
}

function makeOpenScadExportFunction(
	openScadCommand:OpenSCADCommand,
	fsActionRunner:(act:FSAction) => Promise<void>,
) : ActiveFunctionImplementation {
	return async (args:NamedSimplifiedValueExpression[], ctx:ActiveContext) : Promise<Expression> => {
		let inputFilePromise : Promise<FilePath>|undefined;
		//let pluginName : string|undefined;
		let outputFormatPromise : Promise<string>|undefined;
		const definePromises : Record<string, Promise<OpenSCADDefineValue>> = {};
		let m;
		for( const arg of args ) {
			if( arg.name == "input" ) {
				inputFilePromise = ctx.resolver.getFile(arg.valueExpression);
			} else if( arg.name == "output-format" ) {
				outputFormatPromise = ctx.resolver.getString(arg.valueExpression);
			// https://en.wikibooks.org/wiki/OpenSCAD_User_Manual/General#Variables
			} else if( (m = /^defines\/(\$?[a-zA-Z0-9_]+)(?:;type=number|string|expression)$/.exec(arg.name)) != null ) {
				const name = m[1];
				const type = m[2] ?? "expression"; // Unless arg.valueExpression is obviously something else
				let value : Promise<OpenSCADDefineValue>;
				if( type == "number" ) {
					value = ctx.resolver.getNumber(arg.valueExpression);
				} else if( type == "string" ) {
					value = ctx.resolver.getString(arg.valueExpression);
				} else {
					value = ctx.resolver.getString(arg.valueExpression).then(sourceText => ({
						classRef: "http://ns.nuke24.net/OpenSCAD/Expression/SourceText",
						sourceText
					}));
				}
				definePromises[name] = value;
			} else {
				throw new Error(`Unrecognized OpenSCADExport argument: ${arg.name}`);
			}
		}

		const inputFile = await inputFilePromise;
		if( inputFile == undefined ) {
			throw new Error("'input' parameter not specified");
		}
		const outputFormat = await outputFormatPromise;
		if( outputFormat == undefined ) {
			throw new Error("'outputFormat' parameter not specified");
		}
		const defines = await promiseAllObjectValues(definePromises);

		const outputFile = await ctx.resolver.makeTempFile();
		await fsActionRunner(openScadCommand.getConversionAction(inputFile, {
			defines,
			outputFormat,
			outputFile
		}));
		return filePathToExpression(outputFile);
	}
}
export const OPENSCAD_EXPORT_FUNCREF = "http://ns.nuke24.net/SynthGen2100/Functions/OpenSCADExport";

export async function makeTdarModuleFromEnvironment(env:EnvLike, opts:ModuleOptions) : Promise<TDARModule> {
	const openScadCliExe = env.get("OPENSCAD_CLI_EXE"); // Actually the com lol
	if( openScadCliExe != undefined ) {
		const openScadCommand = new OpenSCADCommand({cmd: [openScadCliExe]});
		const version = await openScadCommand.getVersionString();
		const versionedFuncRef = OPENSCAD_EXPORT_FUNCREF+";OpenSCAD-"+version;
		return Promise.resolve({
			functionAliases: {
				[OPENSCAD_EXPORT_FUNCREF]: versionedFuncRef,
			},
			functions: [
				{
					functionRef: versionedFuncRef,
					implementation: makeOpenScadExportFunction(openScadCommand, opts.actionRunner)
				}
			]
		});
	} else {
		return Promise.resolve({
			functions: [
				{
					functionRef: OPENSCAD_EXPORT_FUNCREF,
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
