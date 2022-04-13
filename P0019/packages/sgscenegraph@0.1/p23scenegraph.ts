import { AABB3D } from 'SGP0019PACKAGES/tdvectormath@0.1/AABB3D.ts';
import { TransformationMatrix3D } from 'SGP0019PACKAGES/tdvectormath@0.1/TransformationMatrix3D.ts';
import * as aabb3dutil from 'SGP0019PACKAGES/tdvectormath@0.1/aabb3dutil.ts';

export interface Edge<N> {
	transform : TransformationMatrix3D;
	node : N;
}

/**
 * Scene graph is an *arbitrarily* branching tree,
 * presumably constructed to optimize finding objects
 * in a given spatial area.
 * 
 * The structure of the scene graph may or not have anything
 * to do with some other logical arrangement of world objects,
 * which are represented by payload.
 * 
 * TODO: Remove the template stuff;
 * instead, users can extend it if they want.
 * Maybe even the prerenderable stuff is out of scope.
 */
export interface Node {
	children : Edge<this>[];

	/**
	 * Maximum bounds of the object at this node.
	 * Undefined if not yet calculated.
	 */
	maxBounds? : AABB3D;
}

export function getSceneGraphNodeMaxBounds<N extends Node>(node:N, leafBounds:(node:N)=>AABB3D) : AABB3D {
	if( node.maxBounds ) return node.maxBounds;

	if( node.children.length == 0 ) {
		return node.maxBounds = leafBounds(node);
	}

	const munger = aabb3dutil.MUNGER0;

	munger.aabb = aabb3dutil.copy(leafBounds(node));
	for(const edge of node.children) {
		const childBounds = getSceneGraphNodeMaxBounds(edge.node, leafBounds);
		munger.xf0 = edge.transform;
		munger.growToIncludeXf0TimesAabb(childBounds);
	}
	return munger.aabb;
}
