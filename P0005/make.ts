import Builder, { BuildContext, BuildRule } from 'https://deno.land/x/tdbuilder@0.5.14/Builder.ts';

function denoBundleForWebRule(inputFile:string) : BuildRule {
	return {
		targetType: "file",
		prereqs: [inputFile],
		cmd: [
			Deno.execPath(), "bundle", "tdb:prereq", "tdb:target",
		]
	}
}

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
	"hello-deno-bundle.js": denoBundleForWebRule("hello-deno-bundle.ts"),
	"AudioWorkletDemo.js": denoBundleForWebRule("AudioWorkletDemo.ts"),
	"clean": {
		targetType: "phony",
		invoke() {
			return Promise.all([
				Deno.remove("hello-deno-bundle.js"),
				Deno.remove("AudioWorkletDemo.js"),
			]).then(_ => {});
		}
	}
};

if( import.meta.main ) {
	const builder = new Builder({
		rules: buildRules,
		defaultTargetNames: ["hello-deno-bundle.js", "AudioWorkletDemo.js"],
	});
	builder.processCommandLine(Deno.args).then(Deno.exit);
}
