import {
	SampleChunkable, SampleChunk, SampleChunkOptions, PiecewiseLinearWave, MCAS,
	ReadonlyArrayLike,
} from './mcastypes.ts';
import { isPiecewiseLinearWave, isSampleChunkable } from './mcasfunctions.ts';
import { toAsyncIterable, promiseIterableToAsyncIterable, repeatAsyncIterable } from './iteratorutils.ts';

function concatSampleChunkables(scables:AsyncIterable<SampleChunkable>) : SampleChunkable {
	return {
		getSampleChunks(opts:SampleChunkOptions) : AsyncIterable<SampleChunk> {
			return {
				async *[Symbol.asyncIterator]() {
					for await( const scable of scables ) {
						for await( const chunk of scable.getSampleChunks(opts) ) yield chunk;
					}
				}
			}
		}
	}
}

function repeatSampleChunkable(scable:SampleChunkable, times:number) : SampleChunkable {
	return {
		nativeSampleRate: scable.nativeSampleRate,
		getSampleChunks(opts:SampleChunkOptions) : AsyncIterable<SampleChunk> {
			return repeatAsyncIterable(scable.getSampleChunks(opts), times);
		}
	}
}

const DEFAULT_SAMPLE_RATE = 44100;

interface SoundOutputOpts {
	defaultSampleRate? : number;
}

async function writeSoundAsSgta(sound : SampleChunkable, output : Deno.Writer, opts : SoundOutputOpts) {
	const te = new TextEncoder();
	const nl = te.encode("\n");
	async function writeLine(text:string) {
		await output.write(te.encode(text));
		await output.write(nl);
	}
	function validateSampleData(sampleData:ReadonlyArrayLike<ReadonlyArrayLike<number>>, expectedChannelCount:number) {
		if( sampleData.length != expectedChannelCount ) {
			throw new Error(`Expected ${expectedChannelCount} channels of samples, but got ${sampleData.length}`);
		}
		let sampleCount = undefined;
		for( const samples of sampleData ) {
			if( sampleCount == undefined ) sampleCount = samples.length;
			else if( sampleCount != samples.length ) {
				throw new Error(`Mismatching length of sample data for different channels: ${sampleCount}, ${sampleData.length}`)
			}
		}
		return sampleCount ?? 0;
	}
	for await( const chunk of sound.getSampleChunks({
		requestedSampleRate: sound.nativeSampleRate ?? opts.defaultSampleRate ?? DEFAULT_SAMPLE_RATE
	}) ) {
		const channelCount = chunk.sampleData.length;
		await writeLine(`channel-count ${channelCount}`);
		await writeLine(`sample-rate ${chunk.sampleRate}`);
		const sampleData = chunk.sampleData;
		const length = validateSampleData(sampleData, channelCount);
		const tokens = ["sample-data"];
		for( let i=0; i<length; ++i ) {
			for( let c=0; c<channelCount; ++c ) {
				tokens.push(sampleData[c][i].toFixed(6))
			}
		}
		await writeLine(tokens.join(" "));
	}
}

function generateSampledWave(sampleFunction:(t:number)=>number, sampleCount:number) : PiecewiseLinearWave {
	const sampleSlopes = new Float32Array(sampleCount);
	const sampleValues = new Float32Array(sampleCount);
	for( let i=0; i<sampleCount; ++i ) {
		sampleValues[i] = sampleFunction(i / sampleCount);
	}
	for( let i=0; i<sampleCount; ++i ) {
		sampleSlopes[i] = sampleValues[(i+1)%sampleCount]
	}
	return {
		cycleCount: 1,
		sampleSlopes,
		sampleValues,
	}
}

interface MCASGeneratorModule {
	getMcas(name:string) : MCAS;
}

async function parseSoundRef(s:string) : Promise<MCAS> {
	if( s == 'builtin:sine-1024' ) {
		return generateSampledWave(t => Math.sin(t * Math.PI * 2), 1024);
	}
	if( s == 'builtin:sine-32' ) {
		return generateSampledWave(t => Math.sin(t * Math.PI * 2), 32);
	}

	let m : RegExpExecArray|null;
	if( (m = /^esmod:([^?]+)(?:#(.*))?/.exec(s)) != null ) {
		const modName = m[1];
		const paramString = m[2] ?? "";
		const esModule = await import(modName);
		return (esModule as MCASGeneratorModule).getMcas(paramString);
	}
	
	// TODO: Read from audio files lmao
	throw new Error(`Don't know how to parse sound ref ${s}`);
}

function toSampleChunkable(mcas:MCAS) : SampleChunkable {
	if( isSampleChunkable(mcas) ) return mcas;

	if( isPiecewiseLinearWave(mcas) ) {
		return {
			getSampleChunks(_opts:SampleChunkOptions) : AsyncIterable<SampleChunk> {
				return toAsyncIterable([
					{
						sampleRate: mcas.sampleValues.length / mcas.cycleCount,
						sampleData: [
							mcas.sampleValues
						]
					}
				])
			}
		}
	}

	throw new Error("Don't know how to make SampleChunkable from "+mcas);
}

if( import.meta.main ) {
	let loopTimes = 1;
	// Sample rate to use when sound is agnostic
	let defaultSampleRate : number|undefined = undefined;
	const soundSpecs : string[] = [];
	let slurpRest = false;
	for( const arg of Deno.args ) {
		if( slurpRest ) {
			soundSpecs.push(arg);
			continue;
		}
		let m;
		if( arg == '--loop' ) {
			loopTimes = Infinity;
		} else if( (m = /^--loop=(infinity)$/i.exec(arg)) ) {
			loopTimes = Infinity;
		} else if( (m = /^--loop=(\d+)$/.exec(arg)) ) {
			loopTimes = +m[1];
		} else if( (m = /^--default-sample-rate=(.*)$/.exec(arg)) ) {
			defaultSampleRate = +m[1];
		} else if( arg == "--" ) {
			slurpRest = true;
		} else if( arg.startsWith("-") ) {
			console.error(`Unrecognized argument: ${arg}`);
			Deno.exit(1);
		} else {
			soundSpecs.push(arg);
		}
	}

	if( soundSpecs.length == 0 ) {
		console.warn(`No sounds specified; try 'builtin:sine-1024'`)
	}

	const sounds = soundSpecs.map(r => parseSoundRef(r)).map(mcasPromise => mcasPromise.then(mcas => toSampleChunkable(mcas)));
	const concatenated = concatSampleChunkables(promiseIterableToAsyncIterable(sounds));

	await writeSoundAsSgta(repeatSampleChunkable(concatenated, loopTimes), Deno.stdout, {
		defaultSampleRate,
	});
}
