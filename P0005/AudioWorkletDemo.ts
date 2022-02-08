///<reference types="SGP0019PACKAGES/sgweb@0.1/webaudiotypes.d.ts"/>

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
