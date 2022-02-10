/// <reference no-default-lib="true"/>
/// <reference lib="es2021"/>
/// <reference lib="dom"/>
// For AudioParamMap#get:
/// <reference lib="dom.iterable"/>

interface PiecewiseLinearSampleData {
	classRef: "x:PiecewiseLinearSampleData";
	// sample value at x is sampleInitialValues[floor(x)] + (x-floor(x)) * sampleSlopes[floor(x)]
	sampleInitialValues: ArrayLike<number>;
	sampleSlopes: ArrayLike<number>;
}

interface SimpleSampleData {
	classRef: "x:SimpleSampleData";
	sampleOffset: number; // what point within each sample's period does the sample value represent? 0-1; 0 is reasonable default
	sampleValues: ArrayLike<number>;
}

type SampleData = SimpleSampleData|PiecewiseLinearSampleData;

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

/*const THE_WAVEFORM : SampleData = {
	classRef: "x:SimpleSampleData",
	sampleOffset: 0.25,
	sampleValues: new Array<number>(256).map( (_v,index) => {
		return Math.sin((index+0.25) * Math.PI / 2 / 256)
	}),
};*/

const THE_WAVEFORM = generateSimpleSampleData(128, 0.25, (phase:number) => {
	return Math.sin(phase * Math.PI * 2);
})

interface SampledWaveform {
	sampleData: SampleData;
	/** How many loops are represented by the sample data? */
	cyclesSampled: number;
}

export interface Rectangle<N> {
	minX: N; minY: N;
	maxX: N; maxY: N;
}

export function drawWaveform(sampleData:SampleData, ctx:CanvasRenderingContext2D, destRegion:Rectangle<number>) {
	ctx.fillStyle = "#000";
	const destWidth = destRegion.maxX-destRegion.minX;
	const destHeight = destRegion.maxY-destRegion.minY;
	ctx.fillRect(destRegion.minX, destRegion.minY, destWidth, destHeight);
	ctx.fillStyle = "#FFF";
	const midY = (destRegion.minY + destRegion.maxY) / 2;
	if( sampleData.classRef == "x:SimpleSampleData" ) {
		const values = sampleData.sampleValues;
		const scaledWidth = destWidth / values.length;
		const scaledImpulseWidth = Math.max(1, scaledWidth/4);
		for( let i=0; i<values.length; ++i ) {
			const scaledHeight = values[i] * destHeight/2;
			ctx.fillRect((i+sampleData.sampleOffset) * destWidth / values.length, midY, scaledImpulseWidth, 0-scaledHeight);
			console.log(`ctx.fillRect(${(i+sampleData.sampleOffset) * destWidth / values.length}, ${midY}, ${scaledImpulseWidth}, ${0-scaledHeight});`);
		}
	}
}

export function doThing(canvas:HTMLCanvasElement) {
	//alert("Hei");
	//const aFloatArray = new Float32Array(128);
	//const someNumbers : ArrayLike<number> = aFloatArray; // that works, cool
	const gctx = canvas.getContext("2d");
	console.log(THE_WAVEFORM);
	if( gctx ) {
		console.log("We have context2d; gonna draw on it!");
		drawWaveform(THE_WAVEFORM, gctx, {minX: 0, minY: 0, maxX: gctx.canvas.width, maxY:gctx.canvas.height});
	} else {
		console.error("No context2d!")
	}

	const actx = new AudioContext();
	actx.audioWorklet.addModule('some-processors.js').then( () => {
		const modulator = new OscillatorNode(actx);
		const modGain = new GainNode(actx);
		const noiseGenerator = new AudioWorkletNode(actx, 'wavetable', {
			processorOptions: {
				wavetable: THE_WAVEFORM,
			}
		});
		noiseGenerator.connect(actx.destination);
		
		// Connect the oscillator to 'amplitude' AudioParam.
		const paramAmp = noiseGenerator.parameters.get('amplitude');
		if( paramAmp != undefined ) {
			paramAmp.value = 0.01;
			modulator.connect(modGain).connect(paramAmp);
		}
		
		modulator.frequency.value = 0.5;
		modGain.gain.value = 0.01;
		modulator.start();
	}).catch( err => {
		console.error(err);
	});
}
