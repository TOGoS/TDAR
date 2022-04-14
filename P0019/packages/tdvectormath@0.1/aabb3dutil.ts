import { AABB3D } from './AABB3D.ts';
import { Vector3D } from './Vector3D.ts';
import { ZERO_VECTOR } from './vector3dutil.ts';

export function copy<T>( from:AABB3D<T> ) : AABB3D<T> {
	return {
		minX: from.minX, minY: from.minY, minZ: from.minZ,
		maxX: from.maxX, maxY: from.maxY, maxZ: from.maxZ,
	};
}

export function empty( into:AABB3D<number>={} as AABB3D<number> ) : AABB3D<number> {
	into.minX = into.minY = into.minZ = +Infinity;
	into.maxX = into.maxY = into.maxZ = -Infinity;
	return into;
}

export function isEmpty( aabb:AABB3D ) : boolean {
	if( aabb.minX > aabb.maxX ) return true;
	if( aabb.minY > aabb.maxY ) return true;
	if( aabb.minZ > aabb.maxZ ) return true;
	return false;
}

export const NULL = Object.freeze(empty());

export function intersectsWithOffsetAndScale(a:AABB3D<number>, b:AABB3D<number>, bOffset:Vector3D<number>=ZERO_VECTOR, bScale=1) : boolean {
	if( a.maxX <= b.minX * bScale + bOffset.x ) return false;
	if( a.minX >= b.maxX * bScale + bOffset.x ) return false;
	if( a.maxY <= b.minY * bScale + bOffset.y ) return false;
	if( a.minY >= b.maxY * bScale + bOffset.y ) return false;
	if( a.maxZ <= b.minZ * bScale + bOffset.z ) return false;
	if( a.minZ >= b.maxZ * bScale + bOffset.z ) return false;
	return true;
}

export function unionWithOffsetAndScale( a:AABB3D<number>, b:AABB3D<number>, bOffset:Vector3D<number>=ZERO_VECTOR, bScale=1, into:AABB3D<number>={} as AABB3D<number> ) : AABB3D<number> {
	into.minX = Math.min(a.minX, b.minX * bScale + bOffset.x);
	into.minY = Math.min(a.minX, b.minY * bScale + bOffset.y);
	into.minZ = Math.min(a.minX, b.minZ * bScale + bOffset.z);
	into.maxX = Math.max(a.maxX, b.maxX * bScale + bOffset.x);
	into.maxY = Math.max(a.maxY, b.maxY * bScale + bOffset.y);
	into.maxZ = Math.max(a.maxZ, b.maxZ * bScale + bOffset.z);
	return into;
}


function forEachCornerXyz(aabb:AABB3D, cb:(x:number, y:number, z:number)=>void) : void {
	cb(aabb.minX, aabb.minY, aabb.minZ);
	cb(aabb.maxX, aabb.minY, aabb.minZ);
	cb(aabb.minX, aabb.maxY, aabb.minZ);
	cb(aabb.maxX, aabb.maxY, aabb.minZ);
	cb(aabb.minX, aabb.minY, aabb.maxZ);
	cb(aabb.maxX, aabb.minY, aabb.maxZ);
	cb(aabb.minX, aabb.maxY, aabb.maxZ);
	cb(aabb.maxX, aabb.maxY, aabb.maxZ);
}

import TransformationMatrix3D from './TransformationMatrix3D.ts';
import * as xf3dutil from './matrix3dutil.ts';

/**
 * Modifies an AABB in-place.
 * 
 * Very stateful due to goal of being useable without
 * needing to allocate new objects (including closures).
 * 
 * Be careful to always set .aabb = something before use,
 * and to set .xf0 before using methods that use it
 * (which have 'Xf0' in the name).
 */
export class AABB3DMunger {
	constructor(public aabb:AABB3D = empty()) {
		// Pre-bind all the methods so they can be cheaply passed as callbacks
		this.growToIncludeXyz = this.growToIncludeXyz.bind(this);
		this.growToIncludeXf0TimesXyz = this.growToIncludeXf0TimesXyz.bind(this);
		this.growToIncludeXf0TimesAabb = this.growToIncludeXf0TimesAabb.bind(this);
	}

	clear() {
		const aabb = this.aabb;
		aabb.minX =+ Infinity; aabb.minY =+ Infinity; aabb.minZ =+ Infinity;
		aabb.maxX =- Infinity; aabb.maxY =- Infinity; aabb.maxZ =- Infinity;
	}

	growToIncludeXyz(x:number, y:number, z:number) {
		const aabb = this.aabb;
		aabb.minX = Math.min(aabb.minX, x);
		aabb.maxX = Math.max(aabb.maxX, x);
		aabb.minY = Math.min(aabb.minY, y);
		aabb.maxY = Math.max(aabb.maxY, y);
		aabb.minZ = Math.min(aabb.minZ, z);
		aabb.maxZ = Math.max(aabb.maxZ, z);
	}

	xf0 : TransformationMatrix3D = xf3dutil.identity();

	growToIncludeXf0TimesXyz(x:number, y:number, z:number) {
		xf3dutil.multiplyXyzCallXyz(this.xf0, x, y, z, this.growToIncludeXyz);
	}

	growToIncludeXf0TimesAabb(aabb:AABB3D) {
		// Multiplying by infinite AABBs can be troublesome.
		// Avoid some of those cases by skipping empty ones.
		if( isEmpty(aabb) ) return;
		forEachCornerXyz(aabb, this.growToIncludeXf0TimesXyz);
	}
}

export const MUNGER0 = new AABB3DMunger();
