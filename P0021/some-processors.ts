/// <reference no-default-lib="true"/>
/// <reference lib="es2021"/>
/// <reference lib="dom"/>
// For AudioParamMap#get:
/// <reference lib="dom.iterable"/>

import { LinterpSample, SampledWaveform } from './wavetable.ts';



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


declare let sampleRate : number;



class WavetableNoiseGenerator extends AudioWorkletProcessor {
	static get parameterDescriptors() {
		return [
			{name: 'gain', defaultValue: 0.25, minValue: 0, maxValue: 1},
			{name: 'frequency', defaultValue:  440, minValue: 1/1024, maxValue: 1024*1024}, // TODO: Use octave instead
		];
	}

	protected waveform : SampledWaveform<LinterpSample>;
	protected phase = 0;
	
	constructor(options?: AudioWorkletNodeOptions) {
		super(options);
		this.waveform = options?.processorOptions?.waveform ?? {
			cyclesSampled: 1,
			sampleData: {
				sampleValues: [0],
				sampleRightSlopes: [0],
			}
		}
		///console.log("WavetableNoiseGenerator: Registering 'message' event listener on my port");
		// this.port.addEventListener("message" ...) doesn't seem to work!  use port.onmessage = ... instead
		this.port.onmessage = (mevt) => {
			//console.log("WavetableNoiseGenerator: received message from 'onmessage'");
			if( mevt.data.commandName == "set-waveform" ) {
				//console.log("WavetableNoiseGenerator: received set-sample-data command");
				this.waveform = mevt.data.payload;
			}
		}
	}
	
	process(_inputs:Float32Array[][], outputs:Float32Array[][], parameters:Record<string, Float32Array>) {
		const output = outputs[0];
		const gain = parameters.gain;
		const frequency = parameters.frequency;
		const gainIndexMask = gain.length === 1 ? 0 : 0xFFFFFFFF;
		const frequencyIndexMask = frequency.length === 1 ? 0 : 0xFFFFFFFF;
		
		const sampleRateTimesCycleCount = sampleRate * this.waveform.cyclesSampled;
		const sv = this.waveform.sampleData.sampleValues;
		const ss = this.waveform.sampleData.sampleRightSlopes;
		const sl = sv.length;
		
		for( let c = 0; c < output.length; ++c ) {
			const outputChannel = output[c];
			let phase = this.phase;
			
			for (let i = 0; i < outputChannel.length; ++i) {
				const positionInSample = phase * sl;
				const idx = Math.floor(positionInSample);
				const rat = positionInSample - idx;
				outputChannel[i] = gain[i & gainIndexMask] * (sv[idx] + rat * ss[idx]);

				phase += frequency[i & frequencyIndexMask] / sampleRateTimesCycleCount;
				phase -= Math.floor(phase);
			}

			if( c == output.length-1 ) {
				this.phase = phase;
			}
		}

		return true;
	}
 }
 
 registerProcessor("wavetable", WavetableNoiseGenerator);
 