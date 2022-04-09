// Suggested canonical usage: import * as xf2dutil from '.../matrix2dmath.ts;

import TransformationMatrix2D from './TransformationMatrix2D.ts';
import Vector2D from './Vector2D.ts';

export function identity():TransformationMatrix2D {
	return {
		xx:1, xy:0, x1:0,
		yx:0, yy:1, y1:0,
	}
}

export function fromTranslation(v:Vector2D):TransformationMatrix2D {
	return {
		xx:1, xy:0, x1:v.x,
		yx:0, yy:1, y1:v.y,
	}
}

export function fromScale(s:number|Vector2D):TransformationMatrix2D {
	if( typeof(s) == 'number' ) {
		s = {x:s, y:s};
	}
	return {
		xx:s.x, xy:0, x1:0,
		yx:0, yy:s.y, y1:0,
	}
}

export function multiply(m1:TransformationMatrix2D, m2:TransformationMatrix2D):TransformationMatrix2D {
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

export function multiplyVector(m:TransformationMatrix2D, vec:Vector2D):Vector2D {
	return {
		x: m.xx*vec.x + m.xy*vec.y + m.x1,
		y: m.yx*vec.x + m.yy*vec.y + m.y1,
	};
}

export const IDENTITY = Object.freeze(identity());
