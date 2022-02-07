// I don't have internet connection so am
// copying some definitions from W3-Web_Audio_API-20210617.html

interface AudioParam {
	value : number;
	defaultValue : number;
	minValue : number;
	maxValue : number;
}

interface AudioParamMap {
	get(key:string) : AudioParam;
}

interface AudioWorklet {
	addModule(name:string) : Promise<void>;
}

interface AudioNode {
	connect(destinationNode:AudioNode, output?:number, input?:number) : AudioNode;
	connect(destinationParam:AudioParam, output?:number) : AudioNode;
}

declare class OscillatorNode implements AudioNode {
	constructor(context:AudioContext);
	frequency: AudioParam;
	start(): void;
	connect(destination:AudioNode, output?:number, input?:number) : AudioNode;
	connect(destinationParam:AudioParam, output?:number) : AudioNode;
}

declare class GainNode implements AudioNode {
	constructor(context:AudioContext);
	gain: AudioParam;
	connect(destination:AudioNode, output?:number, input?:number) : AudioNode;
	connect(destinationParam:AudioParam, output?:number) : AudioNode;
}

declare class AudioWorkletNode implements AudioNode {
	constructor(context:AudioContext, workletName:string);
	connect(destination:AudioNode, output?:number, input?:number) : AudioNode;
	connect(destinationParam:AudioParam, output?:number) : AudioNode;
	parameters : AudioParamMap;
}

declare class AudioContext {
	destination : AudioNode;
	audioWorklet : AudioWorklet;
}

function okayGo2(context : AudioContext) {
	context.audioWorklet.addModule('noise-generator.js').then( () => {
		const modulator = new OscillatorNode(context);
		const modGain = new GainNode(context);
		const noiseGenerator = new AudioWorkletNode(context, 'noise-generator');
		noiseGenerator.connect(context.destination);
		
		// Connect the oscillator to 'amplitude' AudioParam.
		const paramAmp = noiseGenerator.parameters.get('amplitude');
		modulator.connect(modGain).connect(paramAmp);
		
		modulator.frequency.value = 0.5;
		modGain.gain.value = 0.75;
		modulator.start();
	}).catch( err => {
		console.error(err);
	});
}

const audioContext2 = new AudioContext();
okayGo2(audioContext2);
