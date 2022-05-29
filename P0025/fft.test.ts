import { transform, inverseTransform } from './fft.ts';
import { assertEquals } from 'https://deno.land/std@0.119.0/testing/asserts.ts';

interface ArrayLike<T> extends Iterable<T> {
	readonly length : number;
	[index:number]: T
	slice() : this;
}

type NumArray = ArrayLike<number>;

function printSamples(real:NumArray, imag:NumArray) {
	for( let i=0; i<real.length; ++i ) {
		console.log(real[i].toFixed(2) + " + " + imag[i].toFixed(2)+"i");
	}
	//console.log( "real:", [...real].map(v => v.toFixed(2)).join(' ') );
	//console.log( "imag:", [...imag].map(v => v.toFixed(2)).join(' ') );
}

function roundish(n:number) {
	n = Math.round(n * 1024) / 1024;
	if( n == 0 ) return 0; // -0 => 0
	return n;
}

Deno.test("fft sort of works", () => {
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

	//printSamples(samplesReal, samplesImag);

	transform(samplesReal, samplesImag);
	//console.log("-- transformed");

	//printSamples(samplesReal, samplesImag);

	for( let h=0; h<harmonics.length/2; ++h ) {
		// https://dsp.stackexchange.com/questions/4825/why-is-the-fft-mirrored
		const demirroredReal = h == 0 ? samplesReal[h] : samplesReal[h] + samplesReal[(size-h)%size];
		assertEquals(roundish(demirroredReal / size), harmonics[h]);
	}

	inverseTransform(samplesReal, samplesImag);
	//console.log("-- transformed back");

	//printSamples(samplesReal, samplesImag);
});
