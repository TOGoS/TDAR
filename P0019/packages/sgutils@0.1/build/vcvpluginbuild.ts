import { copy } from "https://deno.land/std@0.119.0/streams/conversion.ts";
import Builder, { BuildContext, BuildRule } from 'https://deno.land/x/tdbuilder@0.5.10/Builder.ts';
import { cpR, mkParentDirs } from 'https://deno.land/x/tdbuilder@0.5.10/FSUtil.ts';
import { removeFile as makeRemoved } from 'SGP0019PACKAGES/fsaction@0.1/removefile.ts';
import { ActiveResolver } from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';
import { uriToFilePath, filePathToExpression, functionCallExpression } from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';
import { FilePath, moduleRelativePath } from '../path.ts';
import { CCollector, Collected } from 'SGP0019PACKAGES/ccollect@0.1/CCollector.ts';
import { Checkouter, getHostFileSystem } from 'SGP0019PACKAGES/tdccu@0.1/checkout.ts';

// End result of VCV-compiling (short of `make install`-ing) is a '.vcvplugin' file,
// named "$(SLUG)"-"$(VERSION)"-$(ARCH_OS_NAME).vcvplugin (from plugin.mk)
// The plugin is also CPU architecture-specific:
/*

ifneq (,$(findstring x86_64-,$(MACHINE)))
	ARCH_x64 := 1
	ARCH_NAME := x64
else ifneq (,$(findstring i686-,$(MACHINE)))
	ARCH_x86 := 1
	ARCH_NAME := x86
else
$(error Could not determine CPU architecture of $(MACHINE). Try hacking around in arch.mk)
endif

*/
// but ARCH_NAME is *not* included in the name of the .vcvplugin filename for some reason.
// We should include it in the parameters for our wrapper, though,
// and make sure they match!
//
// Shouldn't make caller create a Makefile.
// plugin.json, src/, and res/ should be sufficient.
// Maybe both files/somefile@urn:sha1:blah and dir@x-rdf-subject:urn:sha1:blah should work
// (all would be merged together)

// I'm kind of thinking that it might make sense to create the directory
// and then use Builder to do all the steps to set it up
// and run the compiler......

// Maybe this should be defined in a central place
const HOST_FILESYSTEM = getHostFileSystem(Deno.env);

// Probably common enough to stick in FSAction somewhere
async function prepareToWriteNewFile(file:FilePath) : Promise<void> {
	await makeRemoved(file);
	await mkParentDirs(file);
}

function ccollect(rootFiles:FilePath[], sourceDirs:FilePath[]) : Promise<Collected[]> {
	const cc = new CCollector();
	for( const sd of sourceDirs ) cc.addIncludeDir({
		collectAssociatedCpps: true,
		dir: sd,
	})
	const rootPathSet : Set<string> = new Set();
	for( const rf of rootFiles ) {
		rootPathSet.add(rf);
		cc.addRoot(rf);
	}
	cc.blacklist.push(/^rack\.hpp$/);
	cc.blacklist.push(/^[^\.]+$/); // std includes
	return cc.collect().then( collected => {
		return collected.filter(c => !rootPathSet.has(c.targetFile.fullPath))
	});
}

async function writeCcollected(collected:Collected[], headerDestDir:FilePath, sourceDestFile:FilePath) : Promise<void> {
	await mkParentDirs(sourceDestFile);
	const extLibCpp = await Deno.open(sourceDestFile, {createNew: true, write: true});
	try {
		for( const col of collected ) {
			if( col.disposition == "source" ) {
				const source = await Deno.open(col.targetFile.fullPath, {read:true});
				try {
					await copy(source, extLibCpp);
				} finally {
					source.close();
				}
			} else {
				const headerDestFile = headerDestDir + '/' + col.targetFile.relativePath;
				await mkParentDirs(headerDestFile);
				await Deno.copyFile(col.targetFile.fullPath, headerDestFile);
			}
		}
	} finally {
		extLibCpp.close();
	}
}

/**
 * Create build rule to generate VCV plugin source1 archive
 * from SynthGen plugin definition RDF file
 */
function sgDefToSource1ArchiveBuildRule(opts:{
	resolverPromise: Promise<ActiveResolver>,
	archiveFormat:"tef"|"am",
	pluginDefinitionFile: FilePath,
}) : BuildRule {
	return {
		targetType: "file",
		description: `'${opts.archiveFormat}' archive of VCV plugin source generated from ${opts.pluginDefinitionFile}`,
		prereqs: [opts.pluginDefinitionFile],
		keepOnFailure: false,
		async invoke(ctx:BuildContext) {
			await prepareToWriteNewFile(ctx.targetName);
			await (await opts.resolverPromise).checkOutFile(
				functionCallExpression(
					"http://ns.nuke24.net/SynthGen2100/Functions/SynthGenerate",
					{
						"input": filePathToExpression(ctx.prereqNames[0]),
						"output-format": opts.archiveFormat,
					}
				), ctx.targetName
			);
		}
	}
}

function writeMarkerFile(ctx:BuildContext) : Promise<void> {
	return Deno.writeTextFile(ctx.targetName, "ok");
}

function markerBuildRule(prereqs:string[]) : BuildRule {
	return {
		targetType: "file",
		prereqs,
		description: `Marker file`,
		keepOnFailure: false,
		invoke: writeMarkerFile,
	}
}

async function generatePluginDir(pluginDir:FilePath) : Promise<void> {
	const dirCheckRegex = /^.*\/vcv-plugins\/([^\/]+)$/;
	if( dirCheckRegex.exec(pluginDir) == null ) {
		throw new Error(`Refusing to rm -rf '${pluginDir}' because that path does not look quite as I expect ('something/vcv-plugins/something')`);
	}
	await makeRemoved(pluginDir, {recursive:true});
	await Deno.mkdir(pluginDir, {recursive:true});
	// Alternatively we could use Checkouter to fetch some urn:bitprint: or whatever
	// but this is such a small thing that why bother.
	const makefileText = (await import("./VCVPluginTemplate/Makefile.text.ts")).default;
	await Deno.writeTextFile(pluginDir+"/Makefile", makefileText);
}

async function extractAm(amFile:string, mapping:Record<string,string>, opts:{
	amDecoderCmd:string[], // e.g. [JAVA_EXE, "-jar", AM_DECODER_JAR]
}) : Promise<void> {
	const extractArgs : string[] = [];
	for( const outPath in mapping ) {
		extractArgs.push(`--extract:${outPath}=${mapping[outPath]}`);
	}

	const amStream = await Deno.open(amFile, { read: true });
	try {
		const proc = Deno.run({
			cmd: [...opts.amDecoderCmd, ...extractArgs],
			stdin: "piped"
		});
		try {
			await copy(amStream, proc.stdin);
			proc.stdin.close();
			await proc.status();
		} finally {
			proc.close();
		}
	} finally {
		amStream.close();
	}
}

export type Maker = (dir:FilePath, targetNames:string[], ctx:BuildContext) => Promise<void>;

interface VCVPluginBuilderParams {
	collectableSourceDirs: FilePath[];
	pluginDefinitionFile: FilePath;
	vcvPluginSourcesDir: FilePath; // Archives and plugin source directories will be created under here
	pluginSlug: string;
	pluginPackageSlug: string; // Used to name archive files.  Kind of arbitrary.
	resolverPromise: Promise<ActiveResolver>;
	checkouterPromise: Promise<Checkouter>;
	amDecoderCmd?: string[],
	vcvPluginMaker: Maker; // 'install' or 'dist' will be passed to the maker
}

export function vcvPluginBuildRules(params:VCVPluginBuilderParams) : {[k:string]: BuildRule} {
	const pluginPackageAmFile = `${params.vcvPluginSourcesDir}/${params.pluginPackageSlug}.am`;
	const pluginPackageTefFile = `${params.vcvPluginSourcesDir}/${params.pluginPackageSlug}.tef`;
	const pluginDir = `${params.vcvPluginSourcesDir}/${params.pluginSlug}`;

	function getAmDecodeOptions() {
		if( params.amDecoderCmd ) return {
			amDecoderCmd: params.amDecoderCmd
		};
		throw new Error("amDecoderCmd not configured");
	}

	return {
		[`${pluginDir}/.source0-generated`]: {
			async invoke(ctx:BuildContext) {
				await generatePluginDir(pluginDir);
				await writeMarkerFile(ctx);
			}
		},
		[pluginPackageAmFile]: sgDefToSource1ArchiveBuildRule({
			resolverPromise: params.resolverPromise,
			pluginDefinitionFile: params.pluginDefinitionFile,
			archiveFormat: "am",
		}),
		[pluginPackageTefFile]: sgDefToSource1ArchiveBuildRule({
			resolverPromise: params.resolverPromise,
			pluginDefinitionFile: params.pluginDefinitionFile,
			archiveFormat: "tef",
		}),
		[`${pluginDir}/.synthgenerated-via-am`]: {
			targetType: "file",
			keepOnFailure: false,
			description: `Marker file`,
			prereqs: [`${pluginDir}/.source0-generated`, pluginPackageTefFile],
			async invoke(ctx:BuildContext) : Promise<void> {
				await extractAm(pluginPackageAmFile, {[pluginDir]: `vcv-plugins/${params.pluginSlug}`}, getAmDecodeOptions());
				await writeMarkerFile(ctx);
			}
		},
		[`${pluginDir}/.synthgenerated-via-tef`]: {
			targetType: "file",
			keepOnFailure: false,
			description: `Marker file`,
			prereqs: [`${pluginDir}/.source0-generated`, pluginPackageTefFile],
			async invoke(ctx:BuildContext) : Promise<void> {
				await (await params.checkouterPromise).checkoutFsObject({
					classRef: "http://ns.nuke24.net/TOGVM/Expression/Subject",
					encodingRef: "http://ns.nuke24.net/TOGVM/Encodings/TEFArchive",
					fragmentId: `vcv-plugins/${params.pluginSlug}`,
					sourceExpression: filePathToExpression(pluginPackageTefFile),
				}, HOST_FILESYSTEM, pluginDir, '/', {
					copyishMethodAlternatives: ["copy"] // 'link' is problematic!
				});
				ctx.logger.log(`${pluginPackageTefFile} extracted, supposedly`);
				await Deno.stat(`${pluginDir}/plugin.json`);
				await writeMarkerFile(ctx);
			}
		},
		[`${pluginDir}/.source1-generated`]: markerBuildRule([`${pluginDir}/.synthgenerated-via-tef`]),
		[`${pluginDir}/lib-include`]: { // Actually also `${pluginDir}/lib-src/libs.cpp`
			description: `Header files imported using CCollect to satisfy #includes`,
			prereqs: [`${pluginDir}/.source1-generated`, ...params.collectableSourceDirs],
			async invoke() : Promise<void> {
				await makeRemoved(`${pluginDir}/lib-include`, {recursive:true});
				await makeRemoved(`${pluginDir}/lib-src/libs.cpp`);
				const collected = await ccollect([`${pluginDir}/src/plugin.cpp`], params.collectableSourceDirs);
				await writeCcollected(collected, `${pluginDir}/lib-include`, `${pluginDir}/lib-src/libs.cpp`);
			}
		},
		[`${pluginDir}/.source3-generated`]: markerBuildRule([`${pluginDir}/lib-include`]),
		[`${pluginDir}/dist`]: {
			targetType: "phony",
			description: `Build the VCV Rack plugin\n(target=whatever the host architecture happens to be)`,
			prereqs: [`${pluginDir}/.source3-generated`],
			invoke(ctx:BuildContext) : Promise<void> {
				return params.vcvPluginMaker(pluginDir, ["dist"], ctx);
			}
		},
		[`${pluginDir}/install`]: {
			targetType: "phony",
			description: `Install the built VCV Rack plugin locally`,
			prereqs: [`${pluginDir}/.source3-generated`],
			invoke(ctx:BuildContext) : Promise<void> {
				return params.vcvPluginMaker(pluginDir, ["install"], ctx);
			}
		},
	}
}

export const VCV_MINGW_PACKAGE_LIST = [
	"git", "wget", "make", "tar", "unzip", "zip", "mingw-w64-x86_64-gcc", "mingw-w64-x86_64-gdb", "mingw-w64-x86_64-cmake",
	"autoconf", "automake","mingw-w64-x86_64-libtool", "mingw-w64-x86_64-jq", "python"
];
