// Suggested canonical usage: import * as xf3dutil from '.../matrix3dmath.ts;

import TransformationMatrix3D from './TransformationMatrix3D.ts';
import Vector3D from './Vector3D.ts';

export function multiply(m1:TransformationMatrix3D, m2:TransformationMatrix3D):TransformationMatrix3D {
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

export function multiplyVector(m:TransformationMatrix3D, vec:Vector3D):Vector3D {
	return {
		x: m.xx*vec.x + m.xy*vec.y + m.xz*vec.z + m.x1,
		y: m.yx*vec.x + m.yy*vec.y + m.yz*vec.z + m.y1,
		z: m.zx*vec.x + m.zy*vec.y + m.zz*vec.z + m.z1,
	};
}

export function multiplyXyzCallXyz(m:TransformationMatrix3D, x:number, y:number, z:number, cb:(x:number, y:number, z:number)=>void):void {
	cb(
		m.xx*x + m.xy*y + m.xz*z + m.x1,
		m.yx*x + m.yy*y + m.yz*z + m.y1,
		m.zx*x + m.zy*y + m.zz*z + m.z1,
	);
}

export function identity():TransformationMatrix3D {
	return {
		xx:1, xy:0, xz:0, x1:0,
		yx:0, yy:1, yz:0, y1:0,
		zx:0, zy:0, zz:1, z1:0,
	};
}

export function fromTranslation(v:Vector3D):TransformationMatrix3D {
	return {
		xx:1, xy:0, xz: 0, x1:v.x,
		yx:0, yy:1, yz: 0, y1:v.y,
		zx:0, zy:0, zz: 1, z1:v.z,
	}
}

export function fromScale(s:number|Vector3D):TransformationMatrix3D {
	if( typeof(s) == 'number' ) {
		s = {x:s, y:s, z:s};
	}
	return {
		xx:s.x, xy:0, xz: 0, x1:0,
		yx:0, yy:s.y, yz: 0, y1:0,
		zx:0, zy:0, zz: s.z, z1:0,
	}
}

export function fromXyzAxisAngle( x:number, y:number, z:number, angle:number):TransformationMatrix3D {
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

export function fromAxisAngle( axis:Vector3D, angle:number):TransformationMatrix3D {
	return fromXyzAxisAngle(axis.x, axis.y, axis.z, angle);
}

// input * A = output
// input * A * B = input
// output.x = A.xx*input.x + A.xy*input.y + A.xz*input.z
// output.y = A.yx*input.x + A.yy*input.y + A.yz*input.z
// output.z = A.zx*input.x + A.zy*input.y + A.zz*input.z
// input.x = B.xx*(A.xx*input.x + A.xy*input.y + A.xz*input.z) + B.xy*(A.yx*input.x + A.yy*input.y + A.yz*input.z) + B.xz*(A.zx*input.x + A.zy*input.y + A.zz*input.z)
// B.xx = input.x - B.xy*(A.yx*input.x + A.yy*input.y + A.yz*input.z) + B.xz*(A.zx*input.x + A.zy*input.y + A.zz*input.z)
//        --------------
//        (A.xx*input.x + A.xy*input.y + A.xz*input.z)
//      = 1 - B.xy*(A.yx + A.yy*input.y/input.x + A.yz*input.z/input.x) + B.xz*(A.zx + A.zy*input.y/input.x + A.zz*input.z/input.x)
//        --------------
//        (A.xx + A.xy*input.y/input.x + A.xz*input.z/input.x)
//      = TOO COMPLICATED

import { Matrix, invert as _invert } from './_matrix.ts';

export function toRows<T>( xf:TransformationMatrix3D<T>, itemFromNumber:(n:number)=>T ) : Matrix<T> {
	const zero = itemFromNumber(0);
	const one  = itemFromNumber(1);
	return [
		[xf.xx, xf.xy, xf.xz, xf.x1],
		[xf.yx, xf.yy, xf.yz, xf.y1],
		[xf.zx, xf.zy, xf.zz, xf.z1],
		[ zero,  zero,  zero,   one],
	]
}
export function fromRows<T>( rows:Matrix<T> ) : TransformationMatrix3D<T> {
	return {
		xx: rows[0][0], xy: rows[0][1], xz: rows[0][2], x1: rows[0][3],
		yx: rows[1][0], yy: rows[1][1], yz: rows[1][2], y1: rows[1][3],
		zx: rows[2][0], zy: rows[2][1], zz: rows[2][2], z1: rows[2][3],
	}
}


export function invert( xf:TransformationMatrix3D ) : TransformationMatrix3D {
	return fromRows(_invert(toRows(xf, n=>n)));
}

export const IDENTITY = Object.freeze(identity());
