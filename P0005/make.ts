import Builder, { BuildContext, BuildRule } from 'https://deno.land/x/tdbuilder@0.5.14/Builder.ts';

//import * as ws from "https://deno.land/std@0.125.0/http/file_server.ts";

const CERT_PEM = Deno.env.get("CERT_PEM") ?? "cert.pem";
const PRIVKEY_PEM = Deno.env.get("PRIVKEY_PEM") ?? "privkey.pem";

export const buildRules : Record<string,BuildRule> = {
	"run-web-server": {
		targetType: "phony",
		cmd: [Deno.execPath(), "run", "--allow-net", "--allow-read", "https://deno.land/std@0.125.0/http/file_server.ts"],
	},
	"run-web-server-ssl": {
		targetType: "phony",
		cmd: [
			Deno.execPath(), "run", "--allow-net", "--allow-read",
			"https://deno.land/std@0.125.0/http/file_server.ts",
			"-c", CERT_PEM,
			"-k", PRIVKEY_PEM,
		],
	},
	"hello-deno-bundle.js": {
		targetType: "file",
		prereqs: ["hello-deno-bundle.ts"],
		cmd: [
			Deno.execPath(), "bundle", "tdb:prereq", "tdb:target",
		]
	},
};

if( import.meta.main ) {
	const builder = new Builder({
		rules: buildRules,
		defaultTargetNames: ["hello-deno-bundle.js"],
	});
	builder.processCommandLine(Deno.args).then(Deno.exit);
}
