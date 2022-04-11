import { AABB2D, AABB3D, Vector2D } from './types.ts';
import { ZERO_VECTOR } from './vector3dutil.ts';

export function squareBounds(width:number) : AABB3D<number> {
	return {
		minX: -width/2, maxX: width/2,
		minY: -width/2, maxY: width/2,
		minZ: -width/2, maxZ: width/2,
	};
}

export function intersects(a:AABB2D<number>, b:AABB2D<number>, bOffset:Vector2D<number>=ZERO_VECTOR, bScale=1) : boolean {
	if( a.maxX <= b.minX * bScale + bOffset.x ) return false;
	if( a.minX >= b.maxX * bScale + bOffset.x ) return false;
	if( a.maxY <= b.minY * bScale + bOffset.y ) return false;
	if( a.minY >= b.maxY * bScale + bOffset.y ) return false;
	return true;
}
