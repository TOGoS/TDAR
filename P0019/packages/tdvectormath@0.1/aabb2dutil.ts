import { AABB2D, AABB3D } from './types.ts';

export function squareBounds(width:number) : AABB3D<number> {
	return {
		minX: -width/2, maxX: width/2,
		minY: -width/2, maxY: width/2,
		minZ: -width/2, maxZ: width/2,
	};
}

export function intersects(a:AABB2D<number>, b:AABB2D<number>) : boolean {
	if( a.maxX <= b.minX ) return false;
	if( a.minX >= b.maxX ) return false;
	if( a.maxY <= b.minY ) return false;
	if( a.minY >= b.maxY ) return false;
	return true;
}
