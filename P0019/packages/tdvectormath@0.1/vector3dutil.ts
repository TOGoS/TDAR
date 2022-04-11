import Vector3D from './Vector3D.ts';

export function vectorsAreEqual( v1:Vector3D<number>, v2:Vector3D<number> ):boolean {
	return v1.x == v2.x && v1.y == v2.y && v1.z == v2.z;
}

export function vectorLength( v:Vector3D<number> ):number {
	return Math.sqrt(v.x*v.x + v.y*v.y + v.z*v.z);
}

export function scale( v:Vector3D<number>, scale:number ):Vector3D<number> {
	return {
		x: v.x * scale,
		y: v.y * scale,
		z: v.z * scale,
	};
}

export function normalize( v:Vector3D<number> ):Vector3D<number> {
	const len = vectorLength(v);
	if( len == 0 || len == 1 ) return v;
	return scale(v, 1 / len);
}

export function subtract( minuend:Vector3D<number>, subtrahend:Vector3D<number> ):Vector3D<number> {
	return {
		x: minuend.x - subtrahend.x,
		y: minuend.y - subtrahend.y,
		z: minuend.z - subtrahend.z,
	};
}

export function add( ...vectors:Vector3D<number>[] ):Vector3D<number> {
	let x = 0, y = 0, z = 0;
	for( const v in vectors ) {
		x += vectors[v].x;
		y += vectors[v].y;
		z += vectors[v].z;
	}
	return {x,y,z};
}

export const ZERO_VECTOR = Object.freeze({x:0,y:0,z:0});
export const X_VECTOR = Object.freeze({x:1,y:0,z:0});
export const Y_VECTOR = Object.freeze({x:0,y:1,z:0});
export const Z_VECTOR = Object.freeze({x:0,y:0,z:1});
