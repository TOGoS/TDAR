import { AABB3D } from './AABB3D.ts';
import { Vector3D } from './Vector3D.ts';
import { ZERO_VECTOR } from './vector3dutil.ts';

export function empty( into:AABB3D<number>={} as AABB3D<number> ) : AABB3D<number> {
	into.minX = into.minY = into.minZ = +Infinity;
	into.maxX = into.maxY = into.maxZ = -Infinity;
	return into;
}

export function intersects(a:AABB3D<number>, b:AABB3D<number>, bOffset:Vector3D<number>=ZERO_VECTOR, bScale=1) : boolean {
	if( a.maxX <= b.minX * bScale + bOffset.x ) return false;
	if( a.minX >= b.maxX * bScale + bOffset.x ) return false;
	if( a.maxY <= b.minY * bScale + bOffset.y ) return false;
	if( a.minY >= b.maxY * bScale + bOffset.y ) return false;
	if( a.maxZ <= b.minZ * bScale + bOffset.z ) return false;
	if( a.minZ >= b.maxZ * bScale + bOffset.z ) return false;
	return true;
}

export function union( a:AABB3D<number>, b:AABB3D<number>, bOffset:Vector3D<number>=ZERO_VECTOR, bScale=1, into:AABB3D<number>={} as AABB3D<number> ) : AABB3D<number> {
	into.minX = Math.min(a.minX, b.minX * bScale + bOffset.x);
	into.minY = Math.min(a.minX, b.minY * bScale + bOffset.y);
	into.minZ = Math.min(a.minX, b.minZ * bScale + bOffset.z);
	into.maxX = Math.max(a.maxX, b.maxX * bScale + bOffset.x);
	into.maxY = Math.max(a.maxY, b.maxY * bScale + bOffset.y);
	into.maxZ = Math.max(a.maxZ, b.maxZ * bScale + bOffset.z);
	return into;
}
