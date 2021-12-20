export function leftPad(input:string|number, padLength:number, padSeq=" ") : string {
	input = ""+input;
	if( input.length >= padLength ) return input;

	const neededPadLength = padLength - input.length;

	const prefix = padSeq.repeat(Math.ceil(neededPadLength / padSeq.length));
	return prefix.substr(0, padLength - input.length) + input;
}
