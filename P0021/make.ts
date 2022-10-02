/// <reference no-default-lib="true"/>
// For mysterious reasons, VS code complains without this line in this particular make.ts.
/// <reference lib="deno.window"/>

import Builder, { BuildRule } from 'https://deno.land/x/tdbuilder@0.5.14/Builder.ts';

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

const CERT_PEM = Deno.env.get("CERT_PEM") ?? "../P0019/packages/certs@0.1/synthgen-local-dev.nuke24.net/fullchain.pem";
const PRIVKEY_PEM = Deno.env.get("PRIVKEY_PEM") ?? "../P0019/packages/certs@0.1/synthgen-local-dev.nuke24.net/privkey.pem";

export const buildRules : Record<string,BuildRule> = {
	"www/P0021/P0021.js": denoBundleRule("P0021.ts"),
	"www/P0021/some-processors.js": denoBundleRule("some-processors.ts"),
	"run-web-server": {
		targetType: "phony",
		prereqs: ["www/P0021/P0021.js", "www/P0021/some-processors.js"],
		cmd: [Deno.execPath(), "run", "--allow-net", "--allow-read", "https://deno.land/std@0.125.0/http/file_server.ts", "www"],
	},
	"run-web-server-ssl": {
		targetType: "phony",
		prereqs: ["www/P0021/P0021.js", "www/P0021/some-processors.js"],
		cmd: [
			Deno.execPath(), "run", "--allow-net", "--allow-read",
			"https://deno.land/std@0.125.0/http/file_server.ts",
			"-c", CERT_PEM,
			"-k", PRIVKEY_PEM,
			"www",
		],
	},
};

if( import.meta.main ) {
	const builder = new Builder({
		rules: buildRules,
		defaultTargetNames: ["www/P0021/P0021.js", "www/P0021/some-processors.js"],
	});
	builder.processCommandLine(Deno.args).then(Deno.exit);
}
