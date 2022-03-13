/// <reference no-default-lib="true"/>
// For mysterious reasons, VS code complains without this line in this particular make.ts.
/// <reference lib="deno.window"/>

import Builder, { BuildRule, BuildContext } from 'https://deno.land/x/tdbuilder@0.5.14/Builder.ts';
import * as fsutil from 'https://deno.land/x/tdbuilder@0.5.14/FSUtil.ts';

function denoBundleRule(inputFile:string) : BuildRule {
	return {
		targetType: "file",
		prereqs: [inputFile],
		cmd: [
			Deno.execPath(), "bundle", "--import-map=../P0019/import-map.json","tdb:prereq", "tdb:target",
		]
	}
}

//import * as ws from "https://deno.land/std@0.125.0/http/file_server.ts";
//import { runCmdAndRequireSuccess } from 'SGP0019PACKAGES/sgutils@0.1/cmdutil.ts';
import { copy as copyStream } from 'https://deno.land/std@0.119.0/streams/conversion.ts';

const CERT_PEM = Deno.env.get("CERT_PEM") ?? "../P0019/packages/certs@0.1/synthgen-local-dev.nuke24.net/fullchain.pem";
const PRIVKEY_PEM = Deno.env.get("PRIVKEY_PEM") ?? "../P0019/packages/certs@0.1/synthgen-local-dev.nuke24.net/privkey.pem";

export const buildRules : Record<string,BuildRule> = {
	"www/P0022/libp22.js": denoBundleRule("libp22.ts"),
	//"some-processors.js": denoBundleRule("some-processors.ts"),
	"www": {
		targetType: "directory",
		keepOnFailure: true,
		prereqs: ["www/P0022/libp22.js"],
		invoke(ctx:BuildContext) {
			return Deno.mkdir(ctx.targetName, {recursive:true});
		}
	},
	"run-web-server": {
		targetType: "phony",
		prereqs: ["www"],
		cmd: [Deno.execPath(), "run", "--allow-net", "--allow-read", "https://deno.land/std@0.125.0/http/file_server.ts", "www"],
	},
	"run-web-server-ssl": {
		targetType: "phony",
		prereqs: ["www"],
		cmd: [
			Deno.execPath(), "run", "--allow-net", "--allow-read",
			"https://deno.land/std@0.125.0/http/file_server.ts",
			"-c", CERT_PEM,
			"-k", PRIVKEY_PEM,
			"www",
		],
	},
	"rando-commit-graph.svg": {
		targetType: "file",
		keepOnFailure: false,
		async invoke(ctx:BuildContext) {
			await fsutil.makeRemoved(ctx.targetName);
			const cmd = [Deno.execPath(), "run", "--import-map=../P0019/import-map.json", "CommitGraphVisualizer.demo.ts", "CommitGraphVisualizer.ts"];
			const outStream = await Deno.open(ctx.targetName, {create:true, createNew:true, write:true});
			let proc : Deno.Process|undefined, exitCode : number|undefined;
			try {
				proc = await Deno.run({
					cmd,
					stdin: 'null',
					stdout: 'piped',
				});
				if( proc.stdout ) {
					await copyStream(proc.stdout, outStream);
				} else {
					throw new Error(`Stream had no stdout!`);
				}
			} finally {
				exitCode = (await proc?.status())?.code;
				proc?.close();
			}
			if( exitCode !== 0 ) {
				throw new Error(`'${cmd.join(' ')}' exited with code ${exitCode}`);
			}
		}
	},
	"test": {
		cmd: [Deno.execPath(), "test", "--import-map=../P0019/import-map.json", "."]
	}
};

if( import.meta.main ) {
	const builder = new Builder({
		rules: buildRules,
		defaultTargetNames: ["www"],
	});
	builder.processCommandLine(Deno.args).then(Deno.exit);
}
