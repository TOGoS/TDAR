/// <reference no-default-lib="true"/>
/// <reference lib="es2021"/>
/// <reference lib="dom"/>
// /// <reference lib="deno.ns"/>

// How to extrude a 2D shape along the same plane?

// Let's say left-handed coordinates -- +x=right, +y=down, +z=towards the camera.
// Following OpenGL's defaults (right handed, CCW = front), we'll say that
// clockwise = front.
// In either system, a polygon drawn with sin(ang),cos(ang), where ang is increasing,
// will be front-facing.

import {
	Vector2D,
	TransformationMatrix2D,
	scaleToTransform2d,
	multiplyTransform2d,
	transformVector2d,
	translationToTransform2d,
	IDENTITY_TRANSFORMATION_MATRIX,
} from './vectormath.ts';

function isZero(vec:Vector2D<number>) {
	return vec.x == 0 && vec.y == 0;
}
function vectorLength(vec:Vector2D<number>) : number {
	return Math.sqrt(vec.x*vec.x + vec.y*vec.y);
}

function dotProduct(a:Vector2D<number>, b:Vector2D<number>) : number {
	return a.x*b.x + a.y*b.y;
}
function determinant(a:Vector2D<number>, b:Vector2D<number>) : number {
	return a.x*b.y - a.y*b.x;
}
function angleBetween(a:Vector2D<number>, b:Vector2D<number>) : number {
	if( isZero(a) || isZero(b) ) return 0; // *shrug*

	// https://stackoverflow.com/questions/14066933/direct-way-of-computing-clockwise-angle-between-2-vectors

	return Math.atan2(determinant(a, b), dotProduct(a, b));
}

function subtractVector2d(a:Vector2D, b:Vector2D) : Vector2D {
	return {
		x: a.x - b.x,
		y: a.y - b.y,
	};
}

interface Polygon2D<T=number> {
	points : Vector2D<T>[];
}
interface Shape2D<T=number> {
	polygons: Polygon2D<T>[];
}

function transformPolygon(poly:Polygon2D, xf:TransformationMatrix2D) : Polygon2D {
	return {
		points: poly.points.map(point => transformVector2d(xf, point))
	}
}
function transformShape(s:Shape2D, xf:TransformationMatrix2D) : Shape2D {
	return {
		polygons: s.polygons.map(poly => transformPolygon(poly, xf))
	}
}

function generateShape() : Shape2D<number> {
	const ang0 = Math.random()*Math.PI;
	const ptct = 3 + Math.floor(Math.random()*20);
	const polygons : Polygon2D[] = [];
	{
		const points : Vector2D<number>[] = [];
		for( let i=0; i<ptct; ++i ) {
			const ang = ang0 + 2*Math.PI*i/ptct;
			const amp = 3 + Math.random()*2;
			points.push({
				x: Math.cos(ang) * amp,
				y: Math.sin(ang) * amp,
			});
		}
		polygons.push({points});
	}
	if( Math.random() < 0.5 ) {
		// Make a hole!
		const points : Vector2D<number>[] = [];
		const interiorAmp = Math.random()*2;
		const interiorPtct = 3+Math.floor(Math.random()*5);
		const interiorPt = {
			x: Math.cos(ang0) * interiorAmp,
			y: Math.sin(ang0) * interiorAmp,
		}
		points.push(interiorPt);
		for( let j=0; j<interiorPtct; ++j ) {
			const ang = ang0 - 2*Math.PI*j/interiorPtct;
			points.push({
				x: Math.cos(ang) * interiorAmp,
				y: Math.sin(ang) * interiorAmp,
			});
		}
		polygons.push({points});
	}
	return { polygons };
}

function polygonHullish(shape:Polygon2D, xfA:TransformationMatrix2D, xfB:TransformationMatrix2D) : Polygon2D {
	let pointsA = transformPolygon(shape, xfA).points
	let pointsB = transformPolygon(shape, xfB).points;
	const pointsD:Vector2D<number>[] = [];

	const nextVec = subtractVector2d(pointsA[0], pointsA[pointsA.length-1]);
	const switchVec = subtractVector2d(pointsB[0], pointsA[pointsA.length-1]);
	if( angleBetween(switchVec, nextVec) > 0 ) {
		[pointsA, pointsB] = [pointsB, pointsA];
	}

	for( let i=0; i < pointsA.length; ++i ) {
		pointsD.push(pointsA[i]);
		const iNext = (i+1) % pointsA.length;
		const nextVec = subtractVector2d(pointsA[iNext], pointsA[i]);
		const switchVec = subtractVector2d(pointsB[i], pointsA[i]);
		if( angleBetween(switchVec, nextVec) > 0 ) {
			// Switch!
			pointsD.push(pointsB[i]);
			[pointsA, pointsB] = [pointsB, pointsA];
		}
	}
	return {
		points: pointsD
	};
}
function shapeHullish(shape:Shape2D, xfA:TransformationMatrix2D, xfB:TransformationMatrix2D) : Shape2D {
	return {
		polygons: shape.polygons.map(poly => polygonHullish(poly, xfA, xfB))
	};
}

function polygonToPath(shape:Polygon2D, xf:TransformationMatrix2D, ctx2d:CanvasRenderingContext2D) : void {
	if( shape.points.length == 0 ) return;

	const xfPoints = transformPolygon(shape, xf).points;

	ctx2d.moveTo(xfPoints[0].x, xfPoints[0].y);
	for( let i=1; i<xfPoints.length; ++i ) {
		ctx2d.lineTo(xfPoints[i].x, xfPoints[i].y);
	}
	ctx2d.lineTo(xfPoints[0].x, xfPoints[0].y);
}
function shapeToPath(shape:Shape2D, xf:TransformationMatrix2D, ctx2d:CanvasRenderingContext2D) : void {
	for( const poly of shape.polygons ) {
		polygonToPath(poly, xf, ctx2d);
	}
}


let drawMode = 2;

function redraw(shape:Shape2D, canvas:HTMLCanvasElement) {
	canvas.width = canvas.clientWidth;
	canvas.height = canvas.clientHeight;
	const scale = Math.min(canvas.width, canvas.height) / 12;

	const ctx2d = canvas.getContext('2d');
	if( ctx2d == undefined ) return;

	const scaleXf = scaleToTransform2d(scale);
	const xfObj = multiplyTransform2d(scaleXf, translationToTransform2d({x:-1, y:-1}))
	const xfA = multiplyTransform2d(scaleXf, translationToTransform2d({x:1, y:1}));
	const xfB = multiplyTransform2d(scaleXf, translationToTransform2d({x:3, y:3}));

	const theHullish = shapeHullish(shape, xfA, xfB);

	ctx2d.clearRect(0,0,canvas.width,canvas.height);

	drawMode = drawMode % 3;

	ctx2d.save();
	ctx2d.translate(canvas.width/2, canvas.height/2);
	if( drawMode >= 0 ) {
		ctx2d.fillStyle = '#00000080';
		ctx2d.beginPath();
		shapeToPath(theHullish, IDENTITY_TRANSFORMATION_MATRIX, ctx2d);
		ctx2d.fill();

		ctx2d.fillStyle = '#9090A0FF';
		ctx2d.beginPath();
		shapeToPath(shape, xfObj, ctx2d);
		ctx2d.fill();
	}

	if( drawMode >= 2 ) {
		ctx2d.strokeStyle = 'black';
		ctx2d.lineWidth = 8;
		ctx2d.beginPath();
		shapeToPath(theHullish, IDENTITY_TRANSFORMATION_MATRIX, ctx2d);
		ctx2d.stroke();
	}

	if( drawMode >= 1 ) {
		ctx2d.strokeStyle = '#FF8000FF';
		ctx2d.lineWidth = 2;
		ctx2d.beginPath();
		shapeToPath(shape, xfA, ctx2d);
		ctx2d.stroke();

		ctx2d.strokeStyle = '#FF0000FF';
		ctx2d.beginPath();
		shapeToPath(shape, xfB, ctx2d);
		ctx2d.stroke();
	}
	ctx2d.restore();
}

export function doShadowDemo(params:{canvas:HTMLCanvasElement}) {
	const canvas = params.canvas;
	let shape = generateShape();

	let redrawRequested = false;
	function requestRedraw() {
		if( redrawRequested ) return;
		requestAnimationFrame(() => {
			redraw(shape, canvas);
			redrawRequested = false;
		});
		redrawRequested = true;
	}

	requestRedraw();
	globalThis.addEventListener("resize", () => {
		requestRedraw();
	});
	canvas.addEventListener("click", () => {
		++drawMode;
		requestRedraw();
	});
	canvas.addEventListener("auxclick", (evt:MouseEvent) => {
		if( evt.button != 1 ) return;
		shape = generateShape();
		requestRedraw();
	})
	return {
		randomize() {
			shape = generateShape();
			requestRedraw();
		}
	};
}
