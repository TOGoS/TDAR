import {readAll} from "https://deno.land/std/io/util.ts";

function requireEnv(name:string):string {
	const v = Deno.env.get(name);
	if( v == undefined ) {
		throw new Error(`'${name}' environment variable must be set`);
	}
	return v;
}

let sgtaExe = requireEnv("sgta_exe");
let sgtaSelfTestExe = requireEnv("sgta_self_test_exe");


function prettifyCommandArgument(arg:string) {
	return /[ '"\\\t]/.exec(arg) === null ? arg :
		'"' + arg.replaceAll("\\","\\\\").replaceAll("\"","\\\"").replaceAll("'","\\'").replaceAll("\t","\\t") + '"'
		
}
function prettifyCommand(argv:string[]) : string {
	return argv.map(prettifyCommandArgument).join(' ')
}



export interface TestRunOptions {
	sgtaCommandOptions : string[],
	debugging : boolean,
}

async function pipeFromFile( path:string, writer:Deno.Writer ) {
	let reader = await Deno.open(path);
	let buffer = new Uint8Array(128);;
	let bytesRead:number|null;
	while( (bytesRead = await reader.read(buffer)) !== null ) {
		await writer.write(buffer.subarray(0, bytesRead));
	}
}

async function runWithInput( cmd:string[], inputFile:string|null=null ):Promise<Uint8Array> {
	let p = Deno.run({ cmd, stdin: "piped", stdout: "piped" });
	let writePromise = inputFile == null ? Promise.resolve() : pipeFromFile( inputFile, p.stdin );
	let result = readAll( p.stdout );
	await writePromise;
	p.stdin.close();
	let status = await p.status();
	if( status.success ) return result;
	throw new Error( `${prettifyCommand(cmd)} exited with code ${status.code}` );
}

interface SGTATestsResult {
	maxConcurrentProcessCount : number
}

export async function runAllSgtaTests(options:TestRunOptions):Promise<SGTATestsResult> {
	let currentConcurrentProcessCount = 0;
	let maxConcurrentProcessCount = 0;


	let testPromises:Promise<unknown>[] = [];
	let serialPromise : Promise<unknown> = Promise.resolve(); // Used when in serial test run mode
	const sgtaCommandOptions = options.sgtaCommandOptions;
	let runId = 1000;

	function newLogPrefix() : string {
		return `# testrun${runId++} DE-BUG `;
	}
	
	function addTestPromise(p : Promise<unknown>) {
		testPromises.push(p);
		serialPromise = serialPromise.then(() => p);
	}
	
	addTestPromise(runWithInput( [sgtaSelfTestExe].concat(sgtaCommandOptions).concat([`--log-prefix=${newLogPrefix()}`]) ).then( () => {
		console.error("Self-test passed!");
	}));
	
	interface SGTATestCase {
		inputFile? : string;
		expectedResultsFile? : string;
	};
	
	let testCases : {[k:string]: SGTATestCase} = {}
	function getTestCase( basename:string ) {
		if( testCases[basename] == undefined ) testCases[basename] = {};
		return testCases[basename];
	}

	for await (const dirEntry of Deno.readDir("res/sounds")) {
		let m:RegExpExecArray|null;
		if( dirEntry.isFile ) {
			if( (m = /(.*)\.sgta$/.exec(dirEntry.name)) != null ) {
				getTestCase(m[1]).inputFile = `res/sounds/${dirEntry.name}`;
			} else if( (m = /(.*)\.expected-result.txt$/.exec(dirEntry.name)) != null ) {
				getTestCase(m[1]).expectedResultsFile = `res/sounds/${dirEntry.name}`;
			}
		}
	}

	function dataEqual(a:Uint8Array, b:Uint8Array) {
		if( a.length != b.length ) return false;
		for( let i=0; i<a.length; ++i ) {
			if( a[i] != b[i] ) return false;
		}
		return true;
	}
	
	for( let k in testCases ) {
		let testCase = testCases[k];
		if( testCase.inputFile !== undefined ) {
			const inputFile = testCase.inputFile;

			let testSpecificArgsPromise = Deno.readFile(inputFile).then(input => {
				// Could probably get away with just reading the first few kB or something
				let inputText = new TextDecoder("utf-8").decode(input);
				let m = /^#\s+sgtatool-arguments:\s+(.*)$/m.exec(inputText);
				if( m !== null ) {
					return m[1].split(/\s+/)
				} else {
					return [];
				}
			});
			
			let sgtaCommandPromise = testSpecificArgsPromise.then(testSpecificArgs => {
				return [sgtaExe].concat(sgtaCommandOptions).concat([`--log-prefix=${newLogPrefix()}`]).concat(testSpecificArgs).concat([inputFile]);
			});
			
			let prereq : Promise<unknown> = options.debugging ?
				 serialPromise.then(() => sgtaCommandPromise).then( command => {
					 console.error(`Testing ${prettifyCommand(command)}`);
				 }) : Promise.resolve();
			
			let executionPromise = sgtaCommandPromise.then(async sgtaCommand => {
				await prereq;
				currentConcurrentProcessCount += 1;
				maxConcurrentProcessCount = Math.max(currentConcurrentProcessCount, maxConcurrentProcessCount);
				try {
					return await runWithInput( sgtaCommand );
				} finally {
					currentConcurrentProcessCount -= 1;
				}
			});
			let expectedResultDataPromise = testCase.expectedResultsFile == undefined ? undefined : Deno.readFile(testCase.expectedResultsFile);
			let checkPromise = executionPromise.then( async (output) => {
				const sgtaCommand = await sgtaCommandPromise;
				console.error(`Ran okay with ${testCase.inputFile}, generating ${output.length} bytes`);
				if( expectedResultDataPromise != undefined ) {
					let expectedOutput = await expectedResultDataPromise;
					if( !dataEqual(expectedOutput, output) ) {
						const tempDir = "temp";
						await Deno.mkdir(tempDir, { recursive: true });
						let actualResultFile = `${tempDir}/${k}.actual-result.txt`;
						await Deno.writeFile(actualResultFile, output);
						throw new Error(
							`Oh no, output from ${prettifyCommand(sgtaCommand)} < ${prettifyCommandArgument(inputFile)} (stored in ${actualResultFile}) didn't match ${testCase.expectedResultsFile};\n`+
							`I suggest running: diff -U10 ${testCase.expectedResultsFile} ${actualResultFile}\n`+
							`to see differences`);
					}
					console.error(`${testCase.inputFile} generated the expected result!`);
				}
				console.error();
			});

			addTestPromise(checkPromise);
		}
	}
	
	//return Promise.all(testPromises);
	await serialPromise;
	return {
		maxConcurrentProcessCount
	}
}
