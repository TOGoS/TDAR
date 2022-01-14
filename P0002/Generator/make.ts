import Builder, { BuildContext, BuildRule } from 'https://deno.land/x/tdbuilder@0.5.10/Builder.ts';
import Logger from 'https://deno.land/x/tdbuilder@0.5.10/Logger.ts';
import { walk } from 'https://deno.land/std@0.119.0/fs/walk.ts';

type FilePath = string;

export class PrefixLogger implements Logger {
	public constructor(protected prefix: string, protected parent:Logger) {}

	// deno-lint-ignore no-explicit-any
	public log(thing:any, ...stuff:any[]) {
		this.parent.log(this.prefix, thing, ...stuff);	
	}
	// deno-lint-ignore no-explicit-any
	public warn(thing:any, ...stuff:any[]) {
		this.parent.warn(this.prefix, thing, ...stuff);
	}
	// deno-lint-ignore no-explicit-any
	public error(thing:any, ...stuff:any[]) {
		this.parent.error(this.prefix, thing, ...stuff);
	}
}

////

export function doCmd(opts:Deno.RunOptions) : Promise<Deno.ProcessStatus> {
	const proc = Deno.run(opts);
   return proc.status().finally( () => { proc.close(); } )
}

export function doCmdAndRequireSuccess(opts:Deno.RunOptions) : Promise<void> {
	return doCmd(opts).then( status => {
		return status.code == 0 ? Promise.resolve() : Promise.reject(new Error(`Command exited with status code ${status.code}`));
	});
}

////

async function rustFmt(dir:FilePath, args:string[]=[]) : Promise<void> {
	for await( const entry of walk(dir) ) {
		if( entry.isFile && entry.name.endsWith(".rs") ) {
			await doCmdAndRequireSuccess({cmd: ["rustfmt", ...args, entry.path]});
		}
	}
}

const buildRules : {[name:string]: BuildRule} = {
	"rustfmt-check": {
		targetType: "phony",
		invoke(_ctx:BuildContext) : Promise<void> {
			return rustFmt("src", ["--check"]);
		}
	},
	"rustfmt": {
		targetType: "phony",
		invoke(_ctx:BuildContext) : Promise<void> {
			return rustFmt("src");
		}
	},
	"rustfmt+build": {
		targetType: "phony",
		prereqs: ["rustfmt"],
		cmd: ["cargo","build"]
	},
	"build": {
		targetType: "phony",
		prereqs: ["rustfmt-check"],
		cmd: ["cargo","build"]
	},
	"test": {
		targetType: "phony",
		cmd: ["cargo","test"],
	},
}

if( import.meta.main ) {
	const builder = new Builder({
		logger: new PrefixLogger("SG/P2/Generator builder:", console),
		rules: buildRules,
		globalPrerequisiteNames: ["make.ts"],
		defaultTargetNames: [`build`],
	});

	Deno.exit(await builder.processCommandLine(Deno.args));
}
