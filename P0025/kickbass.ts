/*
 * kickbass.ts: a sound generator (that can be used by rendersound)
 * that generates a downward sweep followed by a constant tone
 * sine wave with zero crossings exactly at the beginning and end.
 */

//// Function cloning/annotation stuff

// Inspiration for function cloning implementation: https://stackoverflow.com/questions/1833588/javascript-clone-a-function

// deno-lint-ignore ban-types
interface FunctionCloneMetadata<F extends Function> {
	_clonedFrom : F&Partial<FunctionCloneMetadata<F>>;
}

// deno-lint-ignore ban-types
function cloneFunction<F extends Function>(f:F&Partial<FunctionCloneMetadata<F>>) : F&FunctionCloneMetadata<F> {
	const originalFunction : F&Partial<FunctionCloneMetadata<F>> = f._clonedFrom == undefined ? f : f._clonedFrom;
	// deno-lint-ignore no-explicit-any
	const clone : F&Partial<FunctionCloneMetadata<F>> = function() { return originalFunction.apply(f, arguments); } as any;
	for( const key in f ) {
		// deno-lint-ignore no-explicit-any
		(clone as any)[key] = (f as any)[key];
	}
	clone._clonedFrom = originalFunction;
	return clone as F&FunctionCloneMetadata<F>;
}

// deno-lint-ignore ban-types
function annotateFunction<A, F extends Function>( func:F, attributes:A ) : F&A {
	const annotated = cloneFunction(func);
	for( const k in attributes ) {
		// deno-lint-ignore no-explicit-any
		(annotated as any)[k] = attributes[k];
	}
	return annotated as F&FunctionCloneMetadata<F>&A;
}

////

interface ReadonlyArrayLike<T> extends Iterable<T> {
	readonly length : number;
	readonly [index:number]: T
}

type UnaryFunction<I,O> = (x:I) => O;
interface Integratable<I,O> {
	integrate(from:I, to:I) : O;
}
type IntegratableFunction<I,O> = UnaryFunction<I,O> & Integratable<I,O>;

type OutOfDomainBehavior<R> = {
	outsideDomainBehavior: "loop"
} | {
	outsideDomainBehavior: "fixed"
	leftValue: R;
	rightValue: R;
}
type HasDomain<D,R> = {
	domainMin: D;
	domainMax: D;
};

function composeFunc1<X,Y,Z>(
	f: UnaryFunction<X,Y>,
	g: UnaryFunction<Y,Z>,
 ) : UnaryFunction<X,Z> {
	return function(x:X) {
		return g(f(x));
	}
}

function interpolateFunc1(
	a : UnaryFunction<number,number>,
	b : UnaryFunction<number,number>,
	amount : UnaryFunction<number,number>,
) : UnaryFunction<number,number> {
	return (x:number) => {
		const ratio = amount(x);
		// It's tempting to go and define addFunc1, subtractFunc1, etc,
		// but that's actually less flexible than 'expression language',
		// since all the operations are UnaryFunctions.
		// Better to represent things with more generic expressions
		// and then compile to unary functions (or whatever) as necessary.
		return a(x) * (1-ratio) + b(x) * ratio;
	}
}

function fdmod(dividend:number, divisor:number) {
	return dividend - divisor * Math.floor(dividend / divisor)
}

function generateFloat32Array(count:number, fn:(index:number)=>number, inputScale=1) : Float32Array {
	const arr = new Float32Array(count);
	for( let i=0; i<count; ++i ) {
		arr[i] = fn(i * inputScale);
	}
	return arr;
}

function generateSlopesFromValues(values:ReadonlyArrayLike<number>, loop=true) : Float32Array {
	const slopes = new Float32Array(values.length);
	for( let i=0; i<values.length; ++i ) {
		const iNext = loop ? (i+1) % values.length : Math.min(values.length-1, i+1);
		slopes[i] = values[iNext] - values[i];
	}
	return slopes;
}

function arrayBackedPiecewiseLinearFunc1(values:ReadonlyArrayLike<number>, _slopes:ReadonlyArrayLike<number>|undefined, inputScale:number, oorb:OutOfDomainBehavior<number>={outsideDomainBehavior:"loop"}) : IntegratableFunction<number,number> {
	const loops = oorb.outsideDomainBehavior == "loop";
	const slopes = _slopes ?? generateSlopesFromValues(values, loops);

	if( values.length != slopes.length ) throw new Error();
	if( values.length == 0 ) throw new Error("Zero-length piecewise linear sample!");
	const unscaled = function(x:number) {
		if( loops ) {
			x = fdmod(x, values.length);
		} else {
			if( x < 0 ) return oorb.leftValue;
			if( x >= values.length ) return oorb.rightValue;
		}
		const xFloor = Math.floor(x);
		const xRatio = x - xFloor;
		//console.log(`Calculating value at ${x}; xFloor=${xFloor}, xRatio=${xRatio}, values[xFloor]=${values[xFloor]}`)
		return values[xFloor] + xRatio * slopes[xFloor];
	}
	const func = function(x:number) {
		return unscaled(x*inputScale);
	} as UnaryFunction<number,number>&Integratable<number,number>&{
		segmentLeftValues: ReadonlyArrayLike<number>;
		segmentSlopes: ReadonlyArrayLike<number>;
		inputScale: number;
	};
	func.integrate = function(leftX:number, rightX:number) {
		leftX *= inputScale;
		rightX *= inputScale;
		let doubleTotal = 0;
		let x = leftX;
		while( x < rightX ) {
			const xCeil = Math.ceil(x);
			const xNext = Math.min(rightX, x == xCeil ? x+1 : xCeil);
			const y0 = unscaled(x);
			const y1 = unscaled(xNext);
			doubleTotal += (y0 + y1) * (xNext - x);
			x = xNext;
		}
		return doubleTotal / 2 / inputScale;
	}
	func.segmentLeftValues = values;
	func.segmentSlopes = slopes;
	func.inputScale = inputScale;
	return func;
}

function arrayBackedPiecewiseLinearFunc1FromFunc1(sampleCount:number, domain:number, fn:UnaryFunction<number,number>&OutOfDomainBehavior<number>) : IntegratableFunction<number,number> {
	const values = generateFloat32Array(sampleCount, fn, domain/sampleCount);
	const slopes = generateSlopesFromValues(values);
	return arrayBackedPiecewiseLinearFunc1(values, slopes, sampleCount/domain, fn as OutOfDomainBehavior<number>);
}

function phaseFromStart(
	sampleCount : number,
	sampleRate : number,
	startPhase : number,
	frequency : Integratable<number,number>,
) : UnaryFunction<number,number> {
	const values = new Float32Array(sampleCount);
	const slopes = new Float32Array(sampleCount);
	let phase = startPhase;
	for( let i=0; i<sampleCount; ++i ) {
		values[i] = phase;
		phase += (slopes[i] = frequency.integrate(i / sampleRate, (i+1) / sampleRate));
	}
	return arrayBackedPiecewiseLinearFunc1(values, slopes, sampleRate);
}

function phaseFromEnd(
	sampleCount : number,
	sampleRate : number,
	endPhase : number,
	frequency : Integratable<number,number>,
) : UnaryFunction<number,number> {
	const values = new Float32Array(sampleCount);
	const slopes = new Float32Array(sampleCount);
	let phase = endPhase;
	for( let i=sampleCount-1; i>=0; --i ) {
		phase -= (slopes[i] = frequency.integrate(i / sampleRate, (i+1) / sampleRate));
		values[i] = phase;
	}
	return arrayBackedPiecewiseLinearFunc1(values, slopes, sampleRate);
}

/**
 * Generate an array of phase data
 * such that the logical beginning and end of the sample
 * (t=0, and t=length) land at startPhase and endPhase.
 * 
 */
 function kickBassPhase(opts : {
	sampleCount : number,
	sampleRate : number,
	frequency : IntegratableFunction<number,number>,
	startPhase : number,
	endPhase : number,
}) : UnaryFunction<number,number> {
	const sampleCount = opts.sampleCount;
	const sampleRate = opts.sampleRate;
	const frequency = opts.frequency;
	const interpAmount = new Float32Array(sampleCount);

	let prevFreq = 0;
	let lastFrequencyChangeIndex = 0;
	for( let i=0; i<sampleCount; ++i ) {
		const f = frequency(i / sampleRate);
		if( f != prevFreq ) {
			lastFrequencyChangeIndex = i;
		}
		prevFreq = f;
	}
	if( lastFrequencyChangeIndex > 0 ) {
		for( let i=0; i<sampleCount; ++i ) {
			interpAmount[i] = Math.min(1, i / lastFrequencyChangeIndex);
		}
	} else {
		throw new Error(`lastFrequencyChangeIndex = 0`);
	}

	const fromEndPhase = phaseFromEnd(sampleCount, sampleRate, opts.endPhase, frequency);
	const adjustedStartPhase = opts.startPhase + Math.round(fromEndPhase(0) - opts.startPhase);
	const fromStartPhase = phaseFromStart(sampleCount, sampleRate, adjustedStartPhase, frequency);
	return interpolateFunc1(fromStartPhase, fromEndPhase,
		arrayBackedPiecewiseLinearFunc1(interpAmount, undefined, sampleRate, {
			outsideDomainBehavior: "fixed",
			leftValue: opts.startPhase,
			rightValue: opts.endPhase,
		}));
}

function kickFreqCurve(transientFrequency:number, bassFrequency:number, dropPower:number, dropDutyCycle:number) : UnaryFunction<number,number>&HasDomain<number,number>&OutOfDomainBehavior<number> {
	return annotateFunction(function(t:number) {
		const ratio = t/dropDutyCycle;
		//console.log(`kickFreqCurve(...)(t=${t}): ratio=${ratio}`)
		if( ratio < 0 || ratio >= 1 ) return bassFrequency;
		//console.log(bassFrequency + (transientFrequency-bassFrequency) * (1-ratio)**dropPower);
		return bassFrequency + (transientFrequency-bassFrequency) * (1-ratio)**dropPower;
	}, {
		domainMin: 0,
		domainMax: 1,
		outsideDomainBehavior: "fixed",
		leftValue: bassFrequency,
		rightValue: bassFrequency,
	} as HasDomain<number,number>&OutOfDomainBehavior<number>);
}

import { toAsyncIterable } from './iteratorutils.ts';
import { SampleChunkOptions, SampleChunkable, SampleChunk } from './mcastypes.ts';

const sineWt = arrayBackedPiecewiseLinearFunc1FromFunc1(256, 1, annotateFunction((x:number) => {
	// Ensure exact values where possible for unit-testing purposes:
	if( x == 0.0  ) return  0;
	if( x == 0.25 ) return  1;
	if( x == 0.5  ) return  0;
	if( x == 0.75 ) return -1;
	if( x == 1.0  ) return  0;
	return Math.sin(x * Math.PI * 2);
}, {
	outsideDomainBehavior: "loop",
	domainMin: 0,
	domainMax: 1,
} as HasDomain<number,number>&OutOfDomainBehavior<number>));

function generateKickBass(length:number, bassPitch:number) : SampleChunkable {
	return {
		getSampleChunks(opts:SampleChunkOptions) : AsyncIterable<SampleChunk> {
			const sampleCount = length * opts.requestedSampleRate;
			return toAsyncIterable([
				{
					sampleRate: opts.requestedSampleRate,
					sampleData: [
						generateFloat32Array(sampleCount, composeFunc1(
							kickBassPhase({
								sampleCount: sampleCount, // 1/4 note at 120BPM
								sampleRate: opts.requestedSampleRate,
								startPhase: 0,
								endPhase: 0,
								frequency: arrayBackedPiecewiseLinearFunc1FromFunc1(1024, 1, kickFreqCurve(3000, bassPitch, 28, 0.25)),
							}),
							sineWt
						), 1/opts.requestedSampleRate)
					]
				}
			]);
		}
	}
}

import { parseNote } from './pitches.ts';
//import { UnhandleableByThisImplementation } from './UnhandleableByThisImplementation.ts';

export function getMcas(paramString:string) : SampleChunkable {
	let pitch = 55;
	let length = 0.5; // 120BPM
	const kickbassParamStrings = paramString.split(';');
	let m : RegExpExecArray|null;
	for( const ps of kickbassParamStrings ) {
		if( ps == '' ) continue;
		if( (m = /^note=(.*)$/.exec(ps)) ) {
			pitch = parseNote(m[1]).frequency;
		} else if( (m = /^length=(\d+)s$/.exec(ps)) ) {
			length = +m[1];
		} else {
			throw new Error(`Unrecognized kickbass parameter: ${ps}`);
		}
	}
	return generateKickBass(length, pitch);
}
