export interface ReadonlyArrayLike<T> extends Iterable<T> {
	readonly length : number;
	readonly [index:number]: T
}

// slugs for common channels
export const CHANSLUG_MONO = "mono";
export const CHANSLUG_LEFT = "left";
export const CHANSLUG_RIGHT = "right";
export const CHANSLUG_CENTER = "center";
export const CHANSLUG_LOWFREQ = "lowfreq";
export const CHANSLUG_SURLEFT = "surleft";
export const CHANSLUG_SURRIGHT = "surright";

export type ChannelIndexMap = {[slug:string]: number};

export interface SampleChunk {
	sampleRate : number;
	channelIndexes? : ChannelIndexMap;
	sampleData : ReadonlyArrayLike<ReadonlyArrayLike<number>>;
}

/** Information about an MCAS, minus the actual sample data */
export interface MCASInfo {
	length : number;
	lengthUnit : "seconds"|"flicks"|"cycles"|"samples";
	channelCount? : number;
	nativeSampleRate? : number;
}

export interface PiecewiseLinearWave {
	cycleCount : number; // How many times does the root note repeat
	sampleValues : ReadonlyArrayLike<number>;
	sampleSlopes : ReadonlyArrayLike<number>;
}

export interface Wavetable {
	waves : PiecewiseLinearWave[];
}

export interface URIRef {
	"@id": string
}

/** Abstract types that can be treated as an MCAS */
export type MCAS = SampleChunkable|URIRef|Wavetable|PiecewiseLinearWave;

export interface SampleChunkOptions {
	requestedSampleRate: number;
}

export interface SampleChunkable {
	nativeSampleRate? : number;
	getSampleChunks(chunkOptions:SampleChunkOptions) : AsyncIterable<SampleChunk>;
}
