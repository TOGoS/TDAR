function linearToSrgb(i:number):number {
	const c = Math.pow(i, 0.45);
	if( c > 1 ) return 255;
	return (c*255)|0;
}

const CC_0 = '0'.charCodeAt(0);
const CC_A_MINUS_10 = 'A'.charCodeAt(0) - 10;
function hexDigit(n:number) : string {
	n = n & 0xF;
	return String.fromCharCode(n + (n < 10 ? CC_0 : CC_A_MINUS_10));
}
/** Turn a linear intensity value into a pair of hex digits representing the sRGB-encoded value */
function mex(c:number) {
	c = linearToSrgb(c);
	return hexDigit(c/16) + hexDigit(c);
}

export interface LinearRGBAColor {
	classRef?: "http://ns.nuke24.net/SynthGen2100/LinearRGBAColor";
	redValue: number;
	greenValue: number;
	blueValue: number;
	opacity: number;
}
export function linearRgbaColor(redValue:number, greenValue:number, blueValue:number, opacity:number) : LinearRGBAColor {
	return {
		redValue,
		greenValue,
		blueValue,
		opacity,
	};
}

// deno-lint-ignore ban-types
class Cache<K extends object,V> {
	#cache = new WeakMap<K,V>();
	#generator : (input:K)=>V;
	constructor(generator:(input:K)=>V) {
		this.#generator = generator;
		this.get = this.get.bind(this);
	}
	get(k:K) : V {
		let v = this.#cache.get(k);
		if( v ) return v;
		v = this.#generator(k);
		this.#cache.set(k,v);
		return v;
	}
}

const rgbaHexColorStringCache = new Cache<LinearRGBAColor,string>((c:LinearRGBAColor) => {
	return "#" + [c.redValue, c.greenValue, c.blueValue, c.opacity].map(mex).join('');
});

export const getRgbaHexColorString = rgbaHexColorStringCache.get;

export function scaleBrightness(c:LinearRGBAColor, scale:number, into:Partial<LinearRGBAColor>={}) : LinearRGBAColor {
	into.classRef = "http://ns.nuke24.net/SynthGen2100/LinearRGBAColor";
	into.redValue = c.redValue * scale;
	into.greenValue = c.greenValue * scale;
	into.blueValue = c.blueValue * scale;
	into.opacity = c.opacity;
	return into as LinearRGBAColor;
}
