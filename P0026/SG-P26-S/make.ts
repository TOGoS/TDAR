import Builder, {
	BuildContext, BuildRule,
	muffledThen, cmdFunc, requireEnvAsync
 } from '../src/sgp26-utils/deno/Builder.ts';
import * as fsutil from '../src/sgp26-utils/deno/FSUtil.ts';
import { PrefixLogger } from '../src/sgp26-utils/deno/Logger.ts';

//// Load environment, set some consts

const VST3_SDK_DIR_PROMISE = requireEnvAsync("VST3_SDK_DIR");
const VST3_CMAKE_COMPILER_PROMISE = requireEnvAsync("VST3_CMAKE_COMPILER", "Visual Studio 16 2019");

//// Specific widget info

class BuildRuleBuilder {
	rules: {[targetName:string]: BuildRule} = {};

	addRules(rules: {[targetName:string]: BuildRule}) {
		for( const r in rules ) {
			this.rules[r] = rules[r];
		}
	}
}

const brb = new BuildRuleBuilder();

interface BuildVariant {
	cmakeArch : string,
}

const ALL_BUILD_VARIANTS : {[k:string]: BuildVariant} = {
	// Names are chosen to match those found in *.vst/Contents
	"x86_64-win": {
		cmakeArch: "x64",
	},
	"x86-win": {
		cmakeArch: "Win32",
	},
};

type FilePath = string;

const buildRoot = "build";
const pluginName = "SG-P26-S";
const archiVstTargetDirs : FilePath[] = [];
const universalVstTargetDir : FilePath = `build/universal/VST3/Debug/${pluginName}.vst3`;

const buildPrereqs = ["src/plugin/cpp"];

for( const variantSlug in ALL_BUILD_VARIANTS ) {
	const variant = ALL_BUILD_VARIANTS[variantSlug];
	const buildDir = `${buildRoot}/${variantSlug}`;
	const cmakeGenerateResult = `${buildDir}/CMakeCache.txt`
	const vst3TargetDir = `${buildDir}/VST3/Debug/${pluginName}.vst3`;
	archiVstTargetDirs.push(vst3TargetDir);

	brb.addRules({
		[cmakeGenerateResult]: {
			description: "CMake-generated build/project files",
			prereqs: ["CMakeLists.txt", "src/plugin/cpp"],
			invoke: cmdFunc(["cmake","-G",VST3_CMAKE_COMPILER_PROMISE,"-A",variant.cmakeArch,"-D",muffledThen(VST3_SDK_DIR_PROMISE, dir => `VST3_SDK_DIR=${dir}`),"-D","SMTG_CREATE_PLUGIN_LINK=0","-S",".","-B",buildDir])
		},
		[vst3TargetDir]: {
			description: `Build for ${variantSlug} target`,
			targetType: "phony", // Let CMake figure it out!
			prereqs: [cmakeGenerateResult, ...buildPrereqs],
			cmd: ["cmake","--build",buildDir]
		},
	});
}

function fileExists(path:FilePath) : Promise<boolean> {
	return Deno.stat(path).then(
		(_ : Deno.FileInfo) => true,
		(e : Error) => {
			if( e.name == "NotFound" ) return false;
			return Promise.reject(e);
		}
	);
}

type CopyFunction = (inPath:FilePath, outPath:FilePath) => Promise<void>;

async function mergeDirs(inPath:FilePath, outPath:FilePath, copier:CopyFunction) : Promise<void> {
	//console.log(`cpRIgnoringExisting('${inPath}', '${outPath}')...`);

	const inStat = await Deno.stat(inPath);
	if( inStat.isDirectory ) {
		for await( const entry of Deno.readDir(inPath) ) {
			await mergeDirs(inPath+"/"+entry.name, outPath+"/"+entry.name, copier);
		}
	} else {
		if( await fileExists(outPath) ) {
			//console.log(`cpRIgnoringExisting('${inPath}', '${outPath}'): is file, target exists; skipping`);
			return;
		} else {
			await fsutil.mkParentDirs(outPath);
			await copier(inPath, outPath);
		}
	}
}

brb.addRules({
	[universalVstTargetDir]: {
		prereqs: archiVstTargetDirs,
		description: "VST3 package containing code for multiple architectures",
		targetType: "phony", // "directory"
		async invoke(ctx:BuildContext) : Promise<void> {
			console.log(`Arch target dirs: ${archiVstTargetDirs.join(';')}`);
			await fsutil.makeRemoved(ctx.targetName, {recursive:true});
			for( const archVst3Dir of archiVstTargetDirs ) {
				await mergeDirs(archVst3Dir, ctx.targetName, Deno.link);
			}
		}
	}
})

/*brb.addRules({
	"clean": {
		targetType: "phony",
		cmd: ["git","clean","-ffdx","."],
	},
});*/

export const buildRules = brb.rules;

if( import.meta.main ) {
	const builder = new Builder({
		logger: new PrefixLogger("SG-P26-S builder:", console),
		rules: buildRules,
		globalPrerequisiteNames: ["make.ts"],
		defaultTargetNames: [universalVstTargetDir],
		buildScriptName: "make.ts",
	});
	builder.processCommandLine(Deno.args).then(Deno.exit);
}
