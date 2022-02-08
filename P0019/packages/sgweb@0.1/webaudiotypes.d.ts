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
