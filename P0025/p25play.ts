interface ReadonlyArrayLike<T> extends Iterable<T> {
	readonly length : number;
	readonly [index:number]: T
}

interface SoundChunk {
	sampleData : ReadonlyArrayLike<ReadonlyArrayLike<number>>;
}

interface Sound {
	channelCount : number;
	sampleRate : number;
	sampleChunks : AsyncIterable<SoundChunk>;
}

async function *toAsyncIterable<T>(iterable:Iterable<T>) : AsyncIterable<T> {
	for( const item of iterable ) yield item;
}

function generateFloat32Array(count:number, fn:(index:number)=>number) : Float32Array {
	const arr = new Float32Array(count);
	for( let i=0; i<count; ++i ) {
		arr[i] = fn(i);
	}
	return arr;
}

const oneSecond440HzSine : Sound = {
	channelCount: 1,
	sampleRate: 44100,
	get sampleChunks() : AsyncIterable<SoundChunk> {
		return toAsyncIterable([
			{
				sampleData: [generateFloat32Array(this.sampleRate, i => {
					const phase = i * 440 / this.sampleRate;
					return Math.sin(phase * 2 * Math.PI);
				})]
			}
		]);
	}
}

async function writeSoundAsSgta(sound : Sound, output : Deno.Writer ) {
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
	const channelCount = sound.channelCount;
	await writeLine(`sample-rate ${sound.sampleRate}`);
	await writeLine(`channel-count ${channelCount}`);
	for await( const chunk of sound.sampleChunks ) {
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

if( import.meta.main ) {
	await writeSoundAsSgta(oneSecond440HzSine, Deno.stdout);
}
