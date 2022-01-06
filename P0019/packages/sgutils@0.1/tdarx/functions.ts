import { FSAction } from 'SGP0019PACKAGES/fsaction@0.1/actions.ts';
import FSActionRunner from 'SGP0019PACKAGES/fsaction@0.1/Runner.ts';
import * as batik from './batik.ts';
import BatikCommand from './BatikCommand.ts';
import {
	ActiveFunctionImplementation,
	ActiveFunctionWithImplementation,
	UnhandleableByThisImplementation,
} from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';
import { FilePath } from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

const JAVA_EXE_ENVKEY = "JAVA_EXE";
const BATIK_RASTERIZER_JAR_ENVKEY = "BATIK_RASTERIZER_JAR";

/** Map<string,string> and Deno.env */
export interface EnvLike {
	get(key: string): string | undefined;
}

type FSActionHandler = (act:FSAction) => Promise<void>;

function getBatikRasterizationImplementation(
	javaExePath:FilePath|undefined,
	batikRasterizerJarPath:FilePath|undefined,
	fsActionHandler:FSActionHandler
) : ActiveFunctionImplementation {
	const reasonsForNotBeingAvailable:string[] = [];

	if( javaExePath == undefined ) reasonsForNotBeingAvailable.push(`${JAVA_EXE_ENVKEY} not set`);
	if( batikRasterizerJarPath == undefined ) reasonsForNotBeingAvailable.push(`${BATIK_RASTERIZER_JAR_ENVKEY} not set`);

	if( javaExePath != undefined && batikRasterizerJarPath != undefined ) {
		const batikCommand = new BatikCommand({
			batikCmd: [javaExePath, "-jar", batikRasterizerJarPath]
		});
		return batik.makeRasterizationFunction(
			batikCommand,
			fsActionHandler,
		);
	} else {
		return () => {
			return Promise.reject(
				new UnhandleableByThisImplementation(
					reasonsForNotBeingAvailable.join(", ")
				)
			);
		}
	}
}

export function getFunctionsFromEnvironment(env:EnvLike)
	: Promise<ActiveFunctionWithImplementation[]>
{
	const funx : ActiveFunctionWithImplementation[] = [];

	const javaExePath = env.get(JAVA_EXE_ENVKEY);
	const batikRasterizerJarPath = env.get(BATIK_RASTERIZER_JAR_ENVKEY);

	const fsActionRunner = new FSActionRunner();
	const fsActionHandler = fsActionRunner.handle.bind(fsActionRunner);

	funx.push({
		functionRef: batik.BATIK_RASTERIZE_FUNCREF,
		implementation: getBatikRasterizationImplementation(javaExePath, batikRasterizerJarPath, fsActionHandler)
	});

	return Promise.resolve(funx);
}
