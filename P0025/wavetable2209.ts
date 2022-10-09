interface RWArrayLike<T> extends Iterable<T> {
	readonly length : number;
	[index:number]: T
	slice() : this;
}

const WT_LENGTH = 1024; // https://help.ableton.com/hc/en-us/articles/360002719179-User-Wavetables
const WT_COUNT = 256;

function saw(phase:number) {
	if(phase == 0 || phase == 1) return 0;
	return 1-2*phase;
}

function normalize(arr:RWArrayLike<number>) {
	let maxabs = 0;
	for( let i=0; i<arr.length; ++i ) {
		maxabs = Math.max(maxabs, Math.abs(arr[i]));
	}
	if( maxabs != 0 && maxabs != 1 ) {
		for( let i=0; i<arr.length; ++i ) {
			arr[i] = arr[i]/maxabs;
		}
	}
}

function clamp(input:number, min:number, max:number) {
	return input < min ? min : input > max ? max : input;
}

function gentab(index:number, into:RWArrayLike<number>) : void {
	// Uh, let's do, uh, sawtooth to overdriven sawtooth
	const rat = index/255;
	const scale = 1+(rat*8);
	for( let i=0; i<into.length; ++i ) {
		into[i] = clamp(scale * saw(i/into.length), -1, 1); 
	}
	normalize(into);
}

console.log("#SGTA/1.0");
console.log("sample-rate "+WT_LENGTH);
console.log("channel-count 1");

const wavdat = new Float32Array(WT_LENGTH);
const strs = new Array<string>(WT_LENGTH);
for( let i=0; i<WT_COUNT; ++i ) {
	gentab(i, wavdat);
	for( let j=0; j<wavdat.length; ++j ) {
		strs[j] = wavdat[j].toFixed(5);
	}
	console.log("sample-data "+strs.join(' '));
}
