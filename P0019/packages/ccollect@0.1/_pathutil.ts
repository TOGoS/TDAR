export function basename(fn:string):string {
	const dirf = fn.lastIndexOf('/');
	if( dirf == -1 ) return fn;
	return fn.substring(dirf+1);
}

export function dirname(fn:string):string {
	const dirf = fn.lastIndexOf('/');
	if( dirf == -1 ) return ".";
	return fn.substring(0,dirf);
}

export function appendPath(dir:string, rel:string) : string {
	dir = dir.replaceAll('\\','/');
	rel = rel.replaceAll('\\','/');
	while( dir.endsWith('/') ) dir = dir.substring(0,dir.length-1);
	let z : number;
	while( rel.startsWith("../") && (z = dir.lastIndexOf('/')) != -1 ) {
		rel = rel.substr(3);
		dir = dir.substr(0, z);
	}
	if( rel == "" ) return dir;
	return dir + "/" + rel;
}
