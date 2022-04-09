import { Vector2D } from './Vector2D.ts';

export function isZero(vec:Vector2D) : boolean {
	return vec.x == 0 && vec.y == 0;
}

export function dotProduct(a:Vector2D, b:Vector2D) : number {
	return a.x*b.x + a.y*b.y;
}

export function determinant(a:Vector2D, b:Vector2D) : number {
	return a.x*b.y - a.y*b.x;
}

export function angleBetween(a:Vector2D, b:Vector2D) : number {
	if( isZero(a) || isZero(b) ) return 0; // *shrug*

	// https://stackoverflow.com/questions/14066933/direct-way-of-computing-clockwise-angle-between-2-vectors

	return Math.atan2(determinant(a, b), dotProduct(a, b));
}

export function subtract(a:Vector2D, b:Vector2D) : Vector2D {
	return {
		x: a.x - b.x,
		y: a.y - b.y,
	};
}
