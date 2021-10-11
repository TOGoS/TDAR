import {readAll} from "https://deno.land/std/io/util.ts";

let sgtaExe = "build/Debug/sgtatool.exe";
let sgtaSelfTestExe = "build/Debug/sgtatool-self-test.exe";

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
	throw new Error( `${cmd.join(' ')} exited with code ${status.code}` );
}

export async function runAllSgtaTests(options:TestRunOptions):Promise<unknown> {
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
			let prereq : Promise<unknown>;
			if( options.debugging ) {
				// Then wait and do things serially
				prereq = serialPromise.then( () => {
					console.error(`Testing with ${testCase.inputFile}...`);
				});
			} else {
				prereq = Promise.resolve();
			}
			
			let executionPromise = prereq.then(() => runWithInput( [sgtaExe].concat(sgtaCommandOptions).concat([`--log-prefix=${newLogPrefix()}`]), testCase.inputFile ));
			let expectedResultDataPromise = testCase.expectedResultsFile == undefined ? undefined : Deno.readFile(testCase.expectedResultsFile);
			let checkPromise = executionPromise.then( async (output) => {
				console.error(`Ran okay with ${testCase.inputFile}, generating ${output.length} bytes`);
				if( expectedResultDataPromise != undefined ) {
					let expectedOutput = await expectedResultDataPromise;
					if( !dataEqual(expectedOutput, output) ) {
						let actualResultFile = `temp/${k}.actual-result.txt`;
						await Deno.writeFile(actualResultFile, output);
						throw new Error(
							`Oh no, output from ${testCase.inputFile} (stored in ${actualResultFile}) didn't match ${testCase.expectedResultsFile};\n`+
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
	return serialPromise; // Same diff!
}
