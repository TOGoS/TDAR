export interface Vector2D<T=number> { x:T, y:T }
export interface Vector3D<T=number> { x:T, y:T, z:T }

export interface TransformationMatrix2D<T=number> {
	xx:T, xy:T, x1:T,
	yx:T, yy:T, y1:T,
}

export interface TransformationMatrix3D<T=number> {
	xx:T, xy:T, xz:T, x1:T,
	yx:T, yy:T, yz:T, y1:T,
	zx:T, zy:T, zz:T, z1:T,
}

export function createIdentityTransform3d():TransformationMatrix3D {
	return {
		xx:1, xy:0, xz:0, x1:0,
		yx:0, yy:1, yz:0, y1:0,
		zx:0, zy:0, zz:1, z1:0,
	};
}

export function translationToTransform2d(v:Vector2D<number>):TransformationMatrix2D {
	return {
		xx:1, xy:0, x1:v.x,
		yx:0, yy:1, y1:v.y,
	}
}

export function translationToTransform3d(v:Vector3D<number>):TransformationMatrix3D {
	return {
		xx:1, xy:0, xz: 0, x1:v.x,
		yx:0, yy:1, yz: 0, y1:v.y,
		zx:0, zy:0, zz: 1, z1:v.z,
	}
}

export function scaleToTransform2d(s:number|Vector2D<number>):TransformationMatrix2D {
	if( typeof(s) == 'number' ) {
		s = {x:s, y:s};
	}
	return {
		xx:s.x, xy:0, x1:0,
		yx:0, yy:s.y, y1:0,
	}
}

export function scaleToTransform3d(s:number|Vector3D<number>):TransformationMatrix3D {
	if( typeof(s) == 'number' ) {
		s = {x:s, y:s, z:s};
	}
	return {
		xx:s.x, xy:0, xz: 0, x1:0,
		yx:0, yy:s.y, yz: 0, y1:0,
		zx:0, zy:0, zz: s.z, z1:0,
	}
}

export function multiplyTransform2d(m1:TransformationMatrix2D, m2:TransformationMatrix2D):TransformationMatrix2D {
	const xx = m1.xx * m2.xx + m1.xy * m2.yx + 0;
	const xy = m1.xx * m2.xy + m1.xy * m2.yy + 0;
	const x1 = m1.xx * m2.x1 + m1.xy * m2.y1 + m1.x1;
	const yx = m1.yx * m2.xx + m1.yy * m2.yx + 0;
	const yy = m1.yx * m2.xy + m1.yy * m2.yy + 0;
	const y1 = m1.yx * m2.x1 + m1.yy * m2.y1 + m1.y1;
	return {
		xx, xy, x1,
		yx, yy, y1,
	};
}

export function multiplyTransform3d(m1:TransformationMatrix3D, m2:TransformationMatrix3D):TransformationMatrix3D {
	const xx = m1.xx * m2.xx + m1.xy * m2.yx + m1.xz * m2.zx + 0;
	const xy = m1.xx * m2.xy + m1.xy * m2.yy + m1.xz * m2.zy + 0;
	const xz = m1.xx * m2.xz + m1.xy * m2.yz + m1.xz * m2.zz + 0;
	const x1 = m1.xx * m2.x1 + m1.xy * m2.y1 + m1.xz * m2.z1 + m1.x1;
	const yx = m1.yx * m2.xx + m1.yy * m2.yx + m1.yz * m2.zx + 0;
	const yy = m1.yx * m2.xy + m1.yy * m2.yy + m1.yz * m2.zy + 0;
	const yz = m1.yx * m2.xz + m1.yy * m2.yz + m1.yz * m2.zz + 0;
	const y1 = m1.yx * m2.x1 + m1.yy * m2.y1 + m1.yz * m2.z1 + m1.y1;
	const zx = m1.zx * m2.xx + m1.zy * m2.yx + m1.zz * m2.zx + 0;
	const zy = m1.zx * m2.xy + m1.zy * m2.yy + m1.zz * m2.zy + 0;
	const zz = m1.zx * m2.xz + m1.zy * m2.yz + m1.zz * m2.zz + 0;
	const z1 = m1.zx * m2.x1 + m1.zy * m2.y1 + m1.zz * m2.z1 + m1.z1;
	return {
		xx, xy, xz, x1,
		yx, yy, yz, y1,
		zx, zy, zz, z1
	};
}

export function transformVector2d(m:TransformationMatrix2D, vec:Vector2D<number>):Vector2D<number> {
	return {
		x: m.xx*vec.x + m.xy*vec.y + m.x1,
		y: m.yx*vec.x + m.yy*vec.y + m.y1,
	};
}

export function transformVector3d(m:TransformationMatrix3D, vec:Vector3D<number>):Vector3D<number> {
	return {
		x: m.xx*vec.x + m.xy*vec.y + m.xz*vec.z + m.x1,
		y: m.yx*vec.x + m.yy*vec.y + m.yz*vec.z + m.y1,
		z: m.zx*vec.x + m.zy*vec.y + m.zz*vec.z + m.z1,
	};
}

export function xyzAxisAngleToTransform( x:number, y:number, z:number, angle:number):TransformationMatrix3D {
	const c = Math.cos(angle);
	const s = Math.sin(angle);
	const t = 1-c;
	// http://www.euclideanspace.com/maths/geometry/rotations/conversions/angleToMatrix/
	return {
		xx:t*x*x + c  , xy:t*x*y - z*s, xz:t*x*z + y*s, x1:0,
		yx:t*x*y + z*s, yy:t*y*y + c  , yz:t*y*z - x*s, y1:0,
		zx:t*x*z - y*s, zy:t*y*z + x*s, zz:t*z*z + c  , z1:0
	};
}

export function axisAngleToTransform( axis:Vector3D<number>, angle:number, dest:TransformationMatrix3D):TransformationMatrix3D {
	return xyzAxisAngleToTransform(axis.x, axis.y, axis.z, angle);
}

export function vectorsAreEqual( v1:Vector3D<number>, v2:Vector3D<number> ):boolean {
	return v1.x == v2.x && v1.y == v2.y && v1.z == v2.z;
}

export function vectorLength( v:Vector3D<number> ):number {
	return Math.sqrt(v.x*v.x + v.y*v.y + v.z*v.z);
}

export function scaleVector( v:Vector3D<number>, scale:number ):Vector3D<number> {
	return {
		x: v.x * scale,
		y: v.y * scale,
		z: v.z * scale,
	};
}

export function normalizeVector( v:Vector3D<number> ):Vector3D<number> {
	const len = vectorLength(v);
	if( len == 0 || len == 1 ) return v;
	return scaleVector(v, 1 / len);
}

export function subtractVectors( minuend:Vector3D<number>, subtrahend:Vector3D<number> ):Vector3D<number> {
	return {
		x: minuend.x - subtrahend.x,
		y: minuend.y - subtrahend.y,
		z: minuend.z - subtrahend.z,
	};
}

export function addVectors( ...vectors:Vector3D<number>[] ):Vector3D<number> {
	let x = 0, y = 0, z = 0;
	for( let v in vectors ) {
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
export const IDENTITY_TRANSFORMATION_MATRIX = Object.freeze(createIdentityTransform3d());
