import { Vector2D, TransformationMatrix2D } from 'SGP0019PACKAGES/tdvectormath@0.1/vectortypes.ts';

export interface StraightPathSegment {
	typeName:"StraightPathSegment";
	startVertexIndex:number;
	endVertexIndex:number;
}
export interface CurvedPathSegment {
	typeName:"ClockwisePathSegment"|"CounterClockwisePathSegment";
	startVertexIndex:number;
	endVertexIndex:number;
	axisVertexIndex:number;
}
export type PathSegment = StraightPathSegment|CurvedPathSegment;

export interface Path {
	classRef: "http://ns.nuke24.net/TTSGCG/Shape2D/Path",
	vertexes: Vector2D[];
	segments: PathSegment[];
}
export interface CompoundShape {
    classRef: "http://ns.nuke24.net/TTSGCG/Shape2D/Compound",
    transformations: TransformationMatrix2D,
    components: Shape2D,
}

type Shape2D = Path|CompoundShape;

export default Shape2D;
