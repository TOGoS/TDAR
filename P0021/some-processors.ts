/// <reference no-default-lib="true"/>
/// <reference lib="es2021"/>
/// <reference lib="dom"/>
// For AudioParamMap#get:
/// <reference lib="dom.iterable"/>

 
// Deno's libs don't seem to know about this stuff:

interface AudioParamDescriptor {
	name: string,
	automationRate?: "a-rate"|"k-rate",
	minValue?: number,
	maxValue?: number,
	defaultValue?: number,
}


interface AudioWorkletProcessor {
	readonly port: MessagePort;
	process(
	  inputs: Float32Array[][],
	  outputs: Float32Array[][],
	  parameters: Record<string, Float32Array>
	): boolean;
}

declare const AudioWorkletProcessor: {
	prototype: AudioWorkletProcessor;
	new (options?: AudioWorkletNodeOptions): AudioWorkletProcessor;
};

declare function registerProcessor(
	name: string,
	processorCtor: (new (
	  options?: AudioWorkletNodeOptions
	) => AudioWorkletProcessor) & {
	  parameterDescriptors?: AudioParamDescriptor[];
	}
) : undefined;


function generateSimpleSampleData(length:number, sampleOffset:number, generator:(phase:number)=>number) : SimpleSampleData {
	const sampleValues = new Float32Array(length);
	for( let i=0; i<length; ++i ) {
		sampleValues[i] = generator((i + sampleOffset) / length);
	}
	return {
		classRef: "x:SimpleSampleData",
		sampleOffset,
		sampleValues,
	}
}



class WavetableNoiseGenerator extends AudioWorkletProcessor {
	static get parameterDescriptors() {
		return [{name: 'amplitude', defaultValue: 0.25, minValue: 0, maxValue: 1}];
	}

	protected sampleData : Float32Array;

	constructor(options?: AudioWorkletNodeOptions) {
		super(options);
		this.sampleData = options?.processorOptions?.sampleData || [0]
	}
	
	process(_inputs:Float32Array[][], outputs:Float32Array[][], parameters:Record<string, Float32Array>) {
		const output = outputs[0];
		const amplitude = parameters.amplitude;
		const isAmplitudeConstant = amplitude.length === 1;
		//console.log( "amplitude[0]:", amplitude[0] );

		for (let channel = 0; channel < output.length; ++channel) {
			const outputChannel = output[channel];
			for (let i = 0; i < outputChannel.length; ++i) {
				// This loop can branch out based on AudioParam array length, but
				// here we took a simple approach for the demonstration purpose.
				outputChannel[i] = 2 * (Math.random() - 0.5) *
						(isAmplitudeConstant ? amplitude[0] : amplitude[i]);
			}
		}

		return true;
	}
 }
 
 registerProcessor("wavetable", WavetableNoiseGenerator);
 