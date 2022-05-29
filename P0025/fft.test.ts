import { transform, inverseTransform } from './fft.ts';
import { assertEquals } from 'https://deno.land/std@0.119.0/testing/asserts.ts';

interface ArrayLike<T> extends Iterable<T> {
	readonly length : number;
	[index:number]: T
	slice() : this;
}

type NumArray = ArrayLike<number>;

const debuggingEnabled = false;

function fftDebug(label:string, real:NumArray, imag:NumArray) {
	if( !debuggingEnabled ) return;
	console.log("-- "+label+":");
	for( let i=0; i<real.length; ++i ) {
		console.log(real[i].toFixed(2) + " + " + imag[i].toFixed(2)+"i");
	}
}

function roundish(n:number) {
	n = Math.round(n * 1024) / 1024;
	if( n == 0 ) return 0; // -0 => 0
	return n;
}

Deno.test("fft outputs represent cos coefficients", () => {
	const size = 8;
	const harmonics = [
		0.125,
		1,
		0.25,
		2,
	]

	const samplesReal = new Float32Array(size);
	const samplesImag = new Float32Array(size);
	for( let i=0; i<size; ++i ) {
		samplesReal[i] = 0;
		samplesImag[i] = 0;
		for( let h=0; h<harmonics.length; ++h ) {
			samplesReal[i] += harmonics[h] * Math.cos(i * h * Math.PI * 2 / size);
		}
	}

	fftDebug("input samples", samplesReal, samplesImag);

	transform(samplesReal, samplesImag);

	fftDebug("dft(input samples)", samplesReal, samplesImag);

	for( let h=0; h<harmonics.length/2; ++h ) {
		// https://dsp.stackexchange.com/questions/4825/why-is-the-fft-mirrored
		const demirroredReal = h == 0 ? samplesReal[h] : samplesReal[h] + samplesReal[(size-h)%size];
		assertEquals(roundish(demirroredReal / size), harmonics[h]);
	}

	inverseTransform(samplesReal, samplesImag);
	
	fftDebug("idft(dft(input samples))", samplesReal, samplesImag);
});

Deno.test("idft(dft(X)) == X", () => {
	const size = 64;
	const inputReal = new Float32Array(size);
	const inputImag = new Float32Array(size);
	for( let i=0; i<size; ++i ) {
		inputReal[i] = roundish(Math.random());
		inputImag[i] = roundish(Math.random());
	}

	const fftReal = new Float32Array(inputReal);
	const fftImag = new Float32Array(inputImag);
	transform(fftReal, fftImag);
	inverseTransform(fftReal, fftImag);

	for( let i=0; i<size; ++i ) {
		assertEquals( roundish(fftReal[i]), inputReal[i] );
		assertEquals( roundish(fftImag[i]), inputImag[i] );
	}
});