interface RWArrayLike<T> extends Iterable<T> {
	readonly length : number;
	[index:number]: T
}

interface ReadonlyArrayLike<T> extends Iterable<T> {
	readonly length : number;
	readonly [index:number]: T
}

interface Wave {
	cycleCount : number; // How many times does the root note repeat
	sampleValues : ReadonlyArrayLike<number>;
	sampleSlopes : ReadonlyArrayLike<number>;
}

function func2Wave(f:(x:number)=>number, sampleCount=1024, cycleCount=1) : Wave {
	const sampleValues = new Float32Array(sampleCount+1);
	const sampleSlopes = new Float32Array(sampleCount);
	for( let i=0; i<=sampleCount; ++i ) sampleValues[i] = f(i/sampleCount);
	for( let i=0; i< sampleCount; ++i ) sampleSlopes[i] = sampleValues[i+1] - sampleValues[i];
	return {
		cycleCount,
		sampleValues: sampleValues.slice(0, sampleCount),
		sampleSlopes,
	};
}

const sine = func2Wave(t => Math.sin(t * Math.PI * 2));
const perfectSaw = func2Wave(t => 1 - 2*t);
const square : Wave = {
	cycleCount: 1,
	sampleValues: [1,-1],
	sampleSlopes: [0,0],
};

function waveValueAt(w:Wave, phase:number) {
	phase = phase - Math.floor(phase / w.cycleCount);
	const sampleIndex = phase * w.sampleValues.length;
	const sample0 = Math.floor(sampleIndex);
	const rat = sampleIndex - sample0;
	// console.log(`# adjusted phase = ${phase}, sampleIndex = ${sampleIndex}`);
	return w.sampleValues[sample0] + rat * w.sampleSlopes[sample0];
}

function lerp(a:number, b:number, rat:number) : number {
	return a + (b-a) * rat;
}

function wavetableValueAt(wt:Wavetable, pos:number, phase:number) {
	const waveIndex = (wt.waves.length - 1) * pos;
	const wave0Index = Math.floor(waveIndex);
	const wave1Index = Math.ceil(waveIndex);
	const faderat = waveIndex - wave0Index;
	return lerp(
		waveValueAt(wt.waves[wave0Index], phase),
		waveValueAt(wt.waves[wave1Index], phase),
		faderat
	);
}

interface Wavetable {
	waves : Wave[];
}

const sineToSaw : Wavetable = {
	waves: [sine, perfectSaw]
}

interface WTSynthVoice {
	frequency : number;
	phases : number[];
	time: number;
}

class WTSynth {
	wavetable : Wavetable = sineToSaw;
	voices : WTSynthVoice[] = [
		{
			frequency: 330,
			phases: [0],
			time: 0,
		}
	];
	process(outputVec:RWArrayLike<number>, sampleRate:number) {
		for( let i=0; i<outputVec.length; ++i ) {
			for( const voice of this.voices ) {
				voice.time += 1/sampleRate;
				for( let p in voice.phases ) {
					outputVec[i] = wavetableValueAt(this.wavetable, 0.5 + 0.5 * Math.sin(voice.time * Math.PI * 2), voice.phases[p]);
					//outputVec[i] = wavetableValueAt(this.wavetable, 1, phase);
					// console.log("# phase "+p+" = "+voice.phases[p]);
					//outputVec[i] = wavetableValueAt(this.wavetable, 1, voice.phases[p]);
					voice.phases[p] += voice.frequency/sampleRate;
					//phase %= 44100; // not sample rate
				}
			}
		}
	}
}

const sampleRate = 44100;
console.log(`sample-rate ${sampleRate}`);
console.log("channel-count 1");
const synth = new WTSynth();
const sampleData = new Array(1024);
for( let i=0; i<10000; ++i ) {
	synth.process(sampleData, sampleRate);
	console.log("sample-data "+sampleData.map(n => n.toFixed(6)).join(" "));
}
