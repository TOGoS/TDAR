/// <reference no-default-lib="true"/>
/// <reference lib="es2021"/>
/// <reference lib="dom"/>
// For AudioParamMap#get:
/// <reference lib="dom.iterable"/>

// This uses types defined in the 'dom' library.
// Be sure to include it in your deno.json, like { "compilerOptions": { lib: ["dom", ...] } }

function okayGo2(context : AudioContext) {
	context.audioWorklet.addModule('noise-generator.js').then( () => {
		const modulator = new OscillatorNode(context);
		const modGain = new GainNode(context);
		const noiseGenerator = new AudioWorkletNode(context, 'noise-generator');
		noiseGenerator.connect(context.destination);
		
		// Connect the oscillator to 'amplitude' AudioParam.
		const paramAmp = noiseGenerator.parameters.get('amplitude');
		if( paramAmp != undefined ) {
			modulator.connect(modGain).connect(paramAmp);
		}
		
		modulator.frequency.value = 0.5;
		modGain.gain.value = 0.75;
		modulator.start();
	}).catch( err => {
		console.error(err);
	});
}

const audioContext2 = new AudioContext();
okayGo2(audioContext2);
