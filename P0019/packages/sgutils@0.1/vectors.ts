export interface Vector2D<T> {
	x: T; y: T;
}
export interface Vector3D<T> {
	x: T; y: T; z: T;
}

////

export interface AABB2D<T> {
	minX: T; minY: T;
	maxX: T; maxY: T;
}
export interface AABB3D<T> {
	minX: T; minY: T; minZ: T;
	maxX: T; maxY: T; maxZ: T;
}

//// Vector constants and functions

function constVec<T>(x:T, y:T, z:T) : Vector3D<T> {
	return Object.freeze({x,y,z});
}

export const ZERO_VECTOR : Vector3D<number> = constVec(0,0,0);

export function addVector3d(a:Vector3D<number>, b:Vector3D<number>, into:Partial<Vector3D<number>>={}) : Vector3D<number> {
	into.x = a.x + b.x;
	into.y = a.y + b.y;
	into.z = a.z + b.z;
	return into as Vector3D<number>;
}

//// AABB constants and functions

export function squareBounds(width:number) : AABB3D<number> {
	return {
		minX: -width/2, maxX: width/2,
		minY: -width/2, maxY: width/2,
		minZ: -width/2, maxZ: width/2,
	};
}

export function aabb2dIntersects(a:AABB2D<number>, b:AABB2D<number>, bOffset:Vector3D<number>=ZERO_VECTOR, bScale=1) : boolean {
	if( a.maxX <= b.minX * bScale + bOffset.x ) return false;
	if( a.minX >= b.maxX * bScale + bOffset.x ) return false;
	if( a.maxY <= b.minY * bScale + bOffset.y ) return false;
	if( a.minY >= b.maxY * bScale + bOffset.y ) return false;
	return true;
}

export function aabb3dIntersects(a:AABB3D<number>, b:AABB3D<number>, bOffset:Vector3D<number>=ZERO_VECTOR, bScale=1) : boolean {
	if( a.maxX <= b.minX * bScale + bOffset.x ) return false;
	if( a.minX >= b.maxX * bScale + bOffset.x ) return false;
	if( a.maxY <= b.minY * bScale + bOffset.y ) return false;
	if( a.minY >= b.maxY * bScale + bOffset.y ) return false;
	if( a.maxZ <= b.minZ * bScale + bOffset.z ) return false;
	if( a.minZ >= b.maxZ * bScale + bOffset.z ) return false;
	return true;
}

export function emptyAabb3d( into:AABB3D<number>={} as AABB3D<number> ) : AABB3D<number> {
	into.minX = into.minY = into.minZ = +Infinity;
	into.maxX = into.maxY = into.maxZ = -Infinity;
	return into;
}

export function aabb3dUnion( a:AABB3D<number>, b:AABB3D<number>, bOffset:Vector3D<number>=ZERO_VECTOR, bScale=1, into:AABB3D<number>={} as AABB3D<number> ) : AABB3D<number> {
	into.minX = Math.min(a.minX, b.minX * bScale + bOffset.x);
	into.minY = Math.min(a.minX, b.minY * bScale + bOffset.y);
	into.minZ = Math.min(a.minX, b.minZ * bScale + bOffset.z);
	into.maxX = Math.max(a.maxX, b.maxX * bScale + bOffset.x);
	into.maxY = Math.max(a.maxY, b.maxY * bScale + bOffset.y);
	into.maxZ = Math.max(a.maxZ, b.maxZ * bScale + bOffset.z);
	return into;
}
