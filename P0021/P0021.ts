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
			//console.log(`ctx.fillRect(${(i+sampleData.sampleOffset) * destWidth / values.length}, ${midY}, ${scaledImpulseWidth}, ${0-scaledHeight});`);
		}
	}
}

interface Frobulator {
	set gain(v:number);
}

export async function doThing(canvas:HTMLCanvasElement) : Promise<Frobulator> {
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

	addEventListener('storage', (evt:StorageEvent) => {
		console.log(`${evt.key} = ${evt.newValue}`);
	});

	let frobulator = {
		gain: 0, // a no-op
	}

	const actx = new AudioContext();
	await actx.audioWorklet.addModule('some-processors.js').then( () => {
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
			//modulator.connect(modGain).connect(paramAmp);
		}
		
		modulator.frequency.value = 0.5;
		modGain.gain.value = 0.01;
		modulator.start();

		frobulator = {
			get gain() : number {
				return modGain.gain.value;
			},
			set gain(v:number) {
				modGain.gain.value = v;
				if( paramAmp ) paramAmp.value = v;
			},
		}	
	}).catch( err => {
		console.error(err);
	});

	return frobulator;
}


export class SGP0019Knob extends HTMLElement {
	#value : number = 0;
	#diameter : number;
	#knobGroup : SVGElement;

	constructor() {
		super();

		const shadow = this.attachShadow({mode: 'open'});
		const diam = +(this.getAttribute("diameter") || "128");
		this.#diameter = diam;
		const cx = diam/2;
		const cy = diam/2;

		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
		svg.setAttribute('width', ""+diam);
		svg.setAttribute('height', ""+diam);
		//svg.setAttribute('style', 'display:inline-block; width: 128px; height: 128px; background-color: black');

		const knobGroup = document.createElementNS('http://www.w3.org/2000/svg','g'); // Doesn't work without proper namespace!
		this.#knobGroup = knobGroup;

		const circle = document.createElementNS('http://www.w3.org/2000/svg','circle'); // Doesn't work without proper namespace!
		circle.setAttribute('cx', ''+cx);
		circle.setAttribute('cy', ''+cy);
		circle.setAttribute('r', ''+(diam/2 - 1));
		circle.setAttribute('style', 'fill: silver; stroke: 1px solid black;');
		knobGroup.appendChild(circle);

		const line = document.createElementNS('http://www.w3.org/2000/svg','line');
		line.setAttribute('style', 'stroke-width: 5px; stroke: black');
		line.setAttribute('x1', ""+cx);
		line.setAttribute('y1', ""+cy);
		line.setAttribute('x2', ""+cx);
		line.setAttribute('y2', ""+ 0);
		knobGroup.appendChild(line);

		this.#updateKnob();

		svg.appendChild(knobGroup);
		shadow.appendChild(svg);

		console.log("A knob is br0n");

		let beinDraggedFromY = 0;
		let beinDraggedFromT = this.#value;
		const knobCircumference = Math.PI * diam;
		const moveProgress = (y:number) => {
			const distPx = (beinDraggedFromY??0) - y;
			const distTurns = distPx / knobCircumference;
			//console.log(`Dragged ${distPx}; turns = ${distTurns}`);
			this.#setValueInternal(beinDraggedFromT + distTurns);
		}
		const mouseMoved = (evt:MouseEvent) => {
			moveProgress(evt.pageY);
		};
		const mouseUpped = (evt:MouseEvent) => {
			document.removeEventListener('mousemove', mouseMoved);
			document.removeEventListener('mouseup', mouseUpped);
			
			if( evt.pageY == beinDraggedFromY && evt.ctrlKey ) {
				this.reset();
			}
			
			beinDraggedFromY = 0;
			beinDraggedFromT = this.#value;
		}
		this.addEventListener('dblclick', (_evt:MouseEvent) => {
			this.reset();
		});
		this.addEventListener('mousedown', (evt:MouseEvent) => {
			beinDraggedFromY = evt.pageY;
			beinDraggedFromT = this.#value;
			evt.stopPropagation();
			document.addEventListener('mousemove', mouseMoved);
			document.addEventListener('mouseup', mouseUpped);
		});
		this.addEventListener('touchstart', (evt:TouchEvent) => {
			if( evt.touches.length == 1 ) {
				beinDraggedFromY = evt.touches[0].pageY;
				beinDraggedFromT = this.#value;
				evt.stopPropagation();
				document.addEventListener('touchmove', (evt:TouchEvent) => {
					if( evt.touches.length == 1 ) {
						moveProgress(evt.touches[0].pageY);
					}
				})
			}
		})

		//this.setAttribute('style', 'display: inline-block; width: 128px; height: 128px');
	}

	public reset() {
		// TODO: Configurable default value and mapping to knob position
		this.#setValueInternal(0);
	}

	#updateKnob() {
		const cx = this.#diameter / 2, cy = this.#diameter / 2;
		this.#knobGroup.setAttribute('transform', `rotate(${this.#value * 360}, ${cx}, ${cy})`);
	}

	#setValueInternal(v:number) {
		this.#value = v;
		this.#updateKnob();
		this.dispatchEvent(new Event('change'));
	}

	public get value() { return this.#value; }

	public set value(v:number) {
		this.#value = v;
		this.#updateKnob();
	}
}
