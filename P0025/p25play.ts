/// <reference lib="deno.ns"/>

interface ReadonlyArrayLike<T> extends Iterable<T> {
	readonly length : number;
	readonly [index:number]: T
}

interface SoundChunk {
	sampleData : ReadonlyArrayLike<ReadonlyArrayLike<number>>;
}

interface Sound {
	channelCount : number;
	sampleRate : number;
	sampleChunks : AsyncIterable<SoundChunk>;
}

function toAsyncIterable<T>(iterable:Iterable<T>) : AsyncIterable<T> {
	return {
		[Symbol.asyncIterator]() {
			const iterator = iterable[Symbol.iterator]();
			return {
				next: () => Promise.resolve(iterator.next())
			}
		}
	}
}
function repeatAsyncIterable<T>(iterable:AsyncIterable<T>, times:number) : AsyncIterable<T> {
	return {
		async *[Symbol.asyncIterator]() {
			let counter = times;
			while( counter > 0 ) {
				for await( const item of iterable ) yield item;
				--counter;
			}
		}
	}
}

function generateFloat32Array(count:number, fn:(index:number)=>number, inputScale=1) : Float32Array {
	const arr = new Float32Array(count);
	for( let i=0; i<count; ++i ) {
		arr[i] = fn(i * inputScale);
	}
	return arr;
}

//// Function stuff

type UnaryFunction<I,O> = (x:I) => O;
interface Integratable<I,O> {
	integrate(from:I, to:I) : O;
}
type IntegratableFunction<I,O> = UnaryFunction<I,O> & Integratable<I,O>;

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

function composeFunc1<X,Y,Z>(
	f: UnaryFunction<X,Y>,
	g: UnaryFunction<Y,Z>,
 ) : UnaryFunction<X,Z> {
	return function(x:X) {
		return g(f(x));
	}
}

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

function fdmod(dividend:number, divisor:number) {
	return dividend - divisor * Math.floor(dividend / divisor)
}

Deno.test("fdmod", () => {
	assertEquals(fdmod( -1  , 5), 4);
	assertEquals(fdmod( -5  , 5), 0);
	assertEquals(fdmod(  1  , 5), 1);
	assertEquals(fdmod(  6  , 5), 1);
	assertEquals(fdmod(  5  , 5), 0);
	assertEquals(fdmod(  5.5, 5), 0.5);
	assertEquals(fdmod(  4.5, 5), 4.5);
});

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

function generateSlopesFromValues(values:ReadonlyArrayLike<number>, loop=true) : Float32Array {
	const slopes = new Float32Array(values.length);
	for( let i=0; i<values.length; ++i ) {
		const iNext = loop ? (i+1) % values.length : Math.min(values.length-1, i+1);
		slopes[i] = values[iNext] - values[i];
	}
	return slopes;
}

function arrayBackedPiecewiseLinearFunc1FromFunc1(sampleCount:number, domain:number, fn:UnaryFunction<number,number>&OutOfDomainBehavior<number>) : IntegratableFunction<number,number> {
	const values = generateFloat32Array(sampleCount, fn, domain/sampleCount);
	const slopes = generateSlopesFromValues(values);
	return arrayBackedPiecewiseLinearFunc1(values, slopes, sampleCount/domain, fn as OutOfDomainBehavior<number>);
}

import { assert, assertEquals } from 'https://deno.land/std@0.119.0/testing/asserts.ts';

Deno.test("mx+b array integration", () => {
	// Let's say the function is:
	// x=0.. 4: constant 5
	// x=4.. 8: ramp from 5 to 8
	// x=8..12; constant 9
	const values = [5,5,5,5,5,6,7,8,9,9,9,9];
	const slopes = [0,0,0,0,1,1,1,1,0,0,0,0];
	const func = arrayBackedPiecewiseLinearFunc1(values, slopes, 1, {outsideDomainBehavior:"loop"});
	assertEquals(func( 0  ), 5.0);
	assertEquals(func( 4  ), 5.0);
	assertEquals(func( 4.5), 5.5);
	assertEquals(func( 7.5), 8.5);
	assertEquals(func( 8.0), 9.0);
	assertEquals(func(11.5), 9.0);
	assertEquals(func(12  ), 5.0); // Because loop
	assertEquals(func(12.5), 5.0); // Because loop
	assertEquals(func(-0.5), 9.0); // Because loop

	assertEquals(func.integrate(0  , 1  ), 5);
	assertEquals(func.integrate(0  , 2  ), 10);
	assertEquals(func.integrate(0  , 0.5), 2.5);
	assertEquals(func.integrate(0.5, 1  ), 2.5);
	assertEquals(func.integrate(7.5, 8.0), (8.5+9)/4);
});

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

const sineWt = arrayBackedPiecewiseLinearFunc1FromFunc1(32, 1, annotateFunction((x:number) => {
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

/*
console.log(
	"sine wavetable values:", (sineWt as any).segmentLeftValues,
	"slopes:", (sineWt as any).segmentSlopes,
	"inputScale:", (sineWt as any).inputScale,
);
*/

Deno.test("sinewt is correct", () => {
	// Classic zero-crossings
	assertEquals(sineWt(0.0), 0);
	assertEquals(sineWt(0.5), 0);
	assertEquals(sineWt(1.0), 0);
	// Should be nonzero!
	assertEquals(sineWt(0.25), 1);
	assertEquals(sineWt(0.75), -1);
})

const oneSecond440HzSine : Sound = {
	channelCount: 1,
	sampleRate: 44100,
	get sampleChunks() : AsyncIterable<SoundChunk> {
		return toAsyncIterable([
			{
				sampleData: [
					generateFloat32Array(this.sampleRate, i => {
						const phase = i * 440 / this.sampleRate;
						return Math.sin(phase * 2 * Math.PI);
					})
				]
			}
		]);
	}
}

const sineFromWavetable : Sound = {
	channelCount: 1,
	sampleRate: 44100,
	get sampleChunks() : AsyncIterable<SoundChunk> {
		return toAsyncIterable([
			{
				sampleData: [
					generateFloat32Array(this.sampleRate, sineWt, 440/this.sampleRate)
				]
			}
		]);
	}
}

//const kickTo55Freq = arrayBackedPiecewiseLinearFunc1FromFunc1(4096, 1, (x) => 55 + 3000 * (1-x)**64, {leftValue: 2055, rightValue: 55});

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

const kickTo55Freq = arrayBackedPiecewiseLinearFunc1FromFunc1(1024, 1, kickFreqCurve(3000, 55, 32, 0.5));

Deno.test("kick to 55 frequency curve", () => {
	assertEquals(kickTo55Freq(0), 3000);
	const midT = 0.125;
	const midFreq = kickTo55Freq(midT);
	assert( midFreq >   55, `Kickbass frequency=${midFreq}; should be > bass frequency at t=${midT}` );
	assert( midFreq < 3000, `Kickbass frequency=${midFreq}; should be < transient frequency at t=${midT}` );
	assertEquals(kickTo55Freq(0.5), 55);
	assertEquals(kickTo55Freq(1  ), 55);
});

function repeatSound(s:Sound, times:number) : Sound {
	return {
		channelCount: s.channelCount,
		sampleRate: s.sampleRate,
		get sampleChunks() : AsyncIterable<SoundChunk> {
			return repeatAsyncIterable(s.sampleChunks, times)
		}
	}
}

function concatSounds(sounds:Iterable<Sound>) : Sound {
	let sampleRate = undefined;
	let channelCount = undefined;
	for( const sound of sounds ) {
		if( channelCount != undefined && sound.channelCount != channelCount ) throw new Error(`Channel count mismatch when concatenating sounds: ${channelCount}, ${sound.channelCount}`);
		if( sampleRate != undefined && sound.sampleRate != sampleRate ) throw new Error(`Sample rate mismatch when concatenating sounds: ${sampleRate}, ${sound.sampleRate}`);

		channelCount = sound.channelCount;
		sampleRate = sound.sampleRate;
	}
	if( channelCount == undefined || sampleRate == undefined ) {
		throw new Error(`No way to represent empty sound lmao; should prly work on that`);
	}
	return {
		channelCount,
		sampleRate,
		get sampleChunks() : AsyncIterable<SoundChunk> {
			return {
				async *[Symbol.asyncIterator]() {
					for( const sound of sounds ) {
						for await( const chunk of sound.sampleChunks ) yield chunk;
					}
				}
			}
		}
	}
}

function generateKickBass(sampleCount:number, bassPitch:number) : Sound {
	return {
		channelCount: 1,
		sampleRate: 44100,
		get sampleChunks() : AsyncIterable<SoundChunk> {
			return toAsyncIterable([
				{
					sampleData: [
						generateFloat32Array(sampleCount, composeFunc1(
							kickBassPhase({
								sampleCount: sampleCount, // 1/4 note at 120BPM
								sampleRate: this.sampleRate,
								startPhase: 0,
								endPhase: 0,
								frequency: arrayBackedPiecewiseLinearFunc1FromFunc1(1024, 1, kickFreqCurve(3000, bassPitch, 28, 0.25)),
							}),
							sineWt
						), 1/this.sampleRate)
					]
				}
			]);
		}
	}
}

const kickTo55 : Sound = {
	channelCount: 1,
	sampleRate: 44100,
	get sampleChunks() : AsyncIterable<SoundChunk> {
		const length = this.sampleRate/2;
		return toAsyncIterable([
			{
				sampleData: [
					generateFloat32Array(length, composeFunc1(
						kickBassPhase({
							sampleCount: length, // 1/4 note at 120BPM
							sampleRate: this.sampleRate,
							startPhase: 0,
							endPhase: 0,
							frequency: arrayBackedPiecewiseLinearFunc1FromFunc1(1024, 1, kickFreqCurve(3000, 55, 28, 0.25)),
						}),
						sineWt
					), 1/this.sampleRate)
				]
			}
		]);
	}
}

const coolBassNotes = ["f1","f#1","g#1","a#1","b","c#2"];

async function writeSoundAsSgta(sound : Sound, output : Deno.Writer ) {
	const te = new TextEncoder();
	const nl = te.encode("\n");
	async function writeLine(text:string) {
		await output.write(te.encode(text));
		await output.write(nl);
	}
	function validateSampleData(sampleData:ReadonlyArrayLike<ReadonlyArrayLike<number>>, expectedChannelCount:number) {
		if( sampleData.length != expectedChannelCount ) {
			throw new Error(`Expected ${expectedChannelCount} channels of samples, but got ${sampleData.length}`);
		}
		let sampleCount = undefined;
		for( const samples of sampleData ) {
			if( sampleCount == undefined ) sampleCount = samples.length;
			else if( sampleCount != samples.length ) {
				throw new Error(`Mismatching length of sample data for different channels: ${sampleCount}, ${sampleData.length}`)
			}
		}
		return sampleCount ?? 0;
	}
	const channelCount = sound.channelCount;
	await writeLine(`sample-rate ${sound.sampleRate}`);
	await writeLine(`channel-count ${channelCount}`);
	for await( const chunk of sound.sampleChunks ) {
		const sampleData = chunk.sampleData;
		const length = validateSampleData(sampleData, channelCount);
		const tokens = ["sample-data"];
		for( let i=0; i<length; ++i ) {
			for( let c=0; c<channelCount; ++c ) {
				tokens.push(sampleData[c][i].toFixed(6))
			}
		}
		await writeLine(tokens.join(" "));
	}
}

import { parseNote } from './pitches.ts';

function parseSound(s:string) : Sound {
	let m;
	if( (m = /^x:kickbass(;.*)$/.exec(s)) ) {
		let pitch = 55;
		let sampleCount = 44100/2; // 1 beat at 120BPM, assuming 44100 sample rate
		const kickbassParamStrings = m[1].split(';');
		for( const ps of kickbassParamStrings ) {
			if( ps == '' ) continue;
			if( (m = /^note=(.*)$/.exec(ps)) ) {
				pitch = parseNote(m[1]).frequency;
			} else if( (m = /^length=(\d+)samples$/.exec(ps)) ) {
				sampleCount = +m[1];
			} else {
				throw new Error(`Unrecognized kickbass parameter: ${ps}`);
			}
		}
		return generateKickBass(sampleCount, pitch);
	}
	throw new Error(`Unrecognized sound specification: ${s} (maybe try 'x:kickbass;note=csharp-3' or something)`)
}

if( import.meta.main ) {
	let loopTimes = 1;
	const soundSpecs : string[] = [];
	let slurpRest = false;
	for( const arg of Deno.args ) {
		if( slurpRest ) {
			soundSpecs.push(arg);
			continue;
		}
		let m;
		if( arg == '--loop' ) {
			loopTimes = Infinity;
		} else if( (m = /--loop=(infinity)/i.exec(arg)) ) {
			loopTimes = Infinity;
		} else if( (m = /--loop=(\d+)/.exec(arg)) ) {
			loopTimes = +m[1];
		} else if( arg == "--" ) {
			slurpRest = true;
		} else if( arg.startsWith("-") ) {
			console.error(`Unrecognized argument: ${arg}`);
		} else {
			soundSpecs.push(arg);
		}
	}

	if( soundSpecs.length == 0 ) {
		console.warn(`No sounds specified; try 'x:kickbass;note=c#-4;length=22050samples' or similar`)
	}

	const sounds = soundSpecs.map(s => parseSound(s));
	const finalSound = concatSounds(sounds);

	await writeSoundAsSgta(repeatSound(finalSound, loopTimes), Deno.stdout);
}
