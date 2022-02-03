import { leftPad } from './strutil.ts';

export function splitPath(path:string, defaultDir=".") : {dir:string, name:string} {
	const li = path.lastIndexOf('/');
	if( li == -1 ) {
		return {dir: defaultDir, name: path};
	} else {
		return {dir: path.substring(0,li), name: path.substring(li+1)};
	}
}

export function generateTempPath(dir:string, basename:string) {
	const date = new Date();
	const dateStr =
		leftPad(date.getFullYear(),4,"0") +
		leftPad(date.getMonth()+1,2,"0") +
		leftPad(date.getDate(),2,"0") +
		"T" +
		leftPad(date.getHours(),2,"0") +
		leftPad(date.getMinutes(),2,"0") +
		leftPad(date.getSeconds(),2,"0") +
		leftPad(date.getMilliseconds(),4,"0");
	const rand = Math.round(Math.random() * 999999999);
	return dir + "/." + basename + "." + dateStr + "." + leftPad(rand, 9, "0") + ".temp";
}
