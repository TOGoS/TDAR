import Builder from '../src/tdbuilder/deno/Builder.ts';

const builder = new Builder();
builder.targets["test"] = {
	description: "Run all unit tests for P0-019",
	cmd: [Deno.execPath(),"test", "--allow-read=src", "src/sgutils-test"]
}
Deno.exit(await builder.processCommandLine(Deno.args));
