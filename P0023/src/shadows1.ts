/// <reference no-default-lib="true"/>
/// <reference lib="es2021"/>
/// <reference lib="dom"/>
// /// <reference lib="deno.ns"/>

import TransformationMatrix3D from 'SGP0019PACKAGES/tdvectormath@0.1/TransformationMatrix3D.ts';
import { Vector3D, AABB2D, AABB3D } from 'SGP0019PACKAGES/tdvectormath@0.1/types.ts';
import * as aabb3dutil from 'SGP0019PACKAGES/tdvectormath@0.1/aabb3dutil.ts';
import * as aabb2dutil from 'SGP0019PACKAGES/tdvectormath@0.1/aabb2dutil.ts';
import * as xf2dutil from 'SGP0019PACKAGES/tdvectormath@0.1/matrix2dutil.ts';
import * as xf3dutil from 'SGP0019PACKAGES/tdvectormath@0.1/matrix3dutil.ts';
import * as vec2dutil from 'SGP0019PACKAGES/tdvectormath@0.1/vector2dutil.ts';
import * as vec3dutil from 'SGP0019PACKAGES/tdvectormath@0.1/vector3dutil.ts';
import {
	ZERO_VECTOR,
} from 'SGP0019PACKAGES/tdvectormath@0.1/vector3dutil.ts';
import { Shape2D, generateShape, shapeHullish, shapeToPath } from './shadows2.ts';
import { WorldViewCanvasManager, PaintArg } from 'SGP0019PACKAGES/sgweb@0.1/gui/WorldViewCanvas.ts';
import { Node as SGNode, Edge as SGEdge, getSceneGraphNodeMaxBounds } from 'SGP0019PACKAGES/sgscenegraph@0.1/p23scenegraph.ts';

const UNIT_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/unit");

type CanvasPixel = number & { [UNIT_SYMBOL]?: "canvas-pixel" };
type ClientPixel = number & { [UNIT_SYMBOL]?: "client-pixel" };
type WorldUnit   = number & { [UNIT_SYMBOL]?: "world-unit" };

interface DrawContext {
	ctx2d : CanvasRenderingContext2D;
	/** Screen space clip rectangle */
	clipRect : AABB2D<CanvasPixel>;
}

interface ShadowDrawContext  extends DrawContext {
	surfaceZ : CanvasPixel;
}

type DrawCallback = (ctx:DrawContext) => void;
type ShadowDrawCallback = (ctx:ShadowDrawContext) => void;

interface ShadowConfig {
	offsetPerLayer: { x:number, y: number }, // Before scaling
	layers: number[],
}

interface ShadowVolume {
	bounds : AABB3D<CanvasPixel>
	draw(this:this, ctx:ShadowDrawContext) : void;
}

interface RenderItemQueue {
	addSurface(layer:number, cb:DrawCallback) : void;
	addShadowVolume(lightId:number, v:ShadowVolume) : void;
	// TODO: Rename; emissive surface; not related to shadows; addLight is confusing
	addLight(layer:number, cb:DrawCallback) : void;
}

interface LayerRenderList {
	z: number;
	shadows: ShadowDrawCallback[], // TODO: Per light
	surfaces: DrawCallback[], // ARIQrderedRenderItem[],
	lights: DrawCallback[],
}

class ARenderItemQueue implements RenderItemQueue {
	#layers = new Map<number, LayerRenderList>();
	#layerCount = 0;

	clear() {
		this.#layers.clear();
		this.#layerCount = 0;
	}

	#getLayer(index:number) : LayerRenderList {
		let layer = this.#layers.get(index);
		if( layer !== undefined ) return layer;

		layer = {
			z: index,
			shadows: [],
			surfaces: [],
			lights: [],
		};
		this.#layers.set(index, layer);
		this.#layerCount = Math.max(this.#layerCount, index+1);
		return layer;
	}

	addShadowVolume(_lightId:number, v:ShadowVolume) : void {
		// For now there is only one light
		// TODO: separate shadow lists for each light
		for( const [l,layerRenderList] of this.#layers ) {
			if( l >= v.bounds.maxZ ) continue;

			layerRenderList.shadows.push(v.draw)
		}
	}
	addSurface(layer:number, cb:DrawCallback) : void {
		layer = Math.floor(layer);
		this.#getLayer(layer).surfaces.push(cb);
	}
	addLight(layer:number, cb:DrawCallback) : void {
		layer = Math.floor(layer);
		this.#getLayer(layer).lights.push(cb);
	}

	getLayerRenderLists() : LayerRenderList[] {
		const listList : LayerRenderList[] = [];
		for( let i=0; i<this.#layerCount; ++i ) {
			const layer = this.#layers.get(i);
			if( layer !== undefined ) {
				listList.push(layer);
			}
		}
		return listList;
	}
}

interface PrerenderContext {
	shadowConfig: ShadowConfig;
	queue: RenderItemQueue;
	clipRect: AABB2D<CanvasPixel>;

	transform: TransformationMatrix3D;
	drawScale: number;
}

interface Prerenderable {
	bounds : AABB3D<WorldUnit>;
	prerender(ctx:PrerenderContext) : void;
}

function sizeOfOverlap(
	a0:number, a1:number,
	b0:number, b1:number,
) {
	return Math.max(0, Math.min(a1,b1) - Math.max(a0,b0));
}

/*
import { assertEquals } from 'https://deno.land/std@0.119.0/testing/asserts.ts';

Deno.test("overlap size", () => {
	assertEquals(sizeOfOverlap(0,5, 5,6), 0);
	assertEquals(sizeOfOverlap(0,5, 4,8), 1);

	assertEquals(sizeOfOverlap(0,5, -5,0), 0);
	assertEquals(sizeOfOverlap(0,5, -5,2), 2);

	assertEquals(sizeOfOverlap(2,5, -5,3), 1);
});
*/

function areaOfRectangleOverlap(
	ax0:number, ay0:number, ax1:number, ay1:number,
	bx0:number, by0:number, bx1:number, by1:number
) {
	return sizeOfOverlap(ax0,ax1, bx0,bx1) * sizeOfOverlap(ay0,ay1, by0,by1);
}

function parseBoolean(bstr:string|undefined, defaultValue:boolean|undefined) : boolean {
	if( bstr == undefined || bstr == "" ) {
		if( typeof defaultValue == 'boolean' ) return defaultValue;
	} else {
		bstr = bstr.trim().toLowerCase();
		if( bstr == "false" || bstr == "no" || bstr == "off" ) return false;
		if( bstr == "true" || bstr == "yes" || bstr == "on" ) return true;
	}
	throw new Error(`Failed to parse ${bstr} as boolean`);
}

const renderParams = {
	maxOverlapBeforeSplittingShadows: 64,
	smoothingEnabled: false,
};
const renderStats = {
	fullyDrawnShadowCount: 0,
	startTime: 0,
	endTime: 0,
	reset() {
		this.startTime = 0;
		this.endTime = 0;
		this.fullyDrawnShadowCount = 0;
	}
};

interface Prism {
	shape: Shape2D;
	minZ: number;
	maxZ: number;
}

function prismBounds(prism:Prism) {
	const bounds = aabb3dutil.empty();
	bounds.minZ = prism.minZ;
	bounds.maxZ = prism.maxZ;
	for( const poly of prism.shape.polygons ) {
		for( const point of poly.points ) {
			if( point.x < bounds.minX ) bounds.minX = point.x;
			if( point.x > bounds.maxX ) bounds.maxX = point.x;
			if( point.y < bounds.minY ) bounds.minY = point.y;
			if( point.y > bounds.maxY ) bounds.maxY = point.y;
		}
	}
	return bounds;
}

const SCRATCH_VECTOR = {x:0, y:0};

class PrismRenderable implements Prerenderable {
	bounds : AABB3D<WorldUnit>;

	constructor(protected prism:Prism, protected color:string) {
		this.bounds = prismBounds(prism);
	}

	prerender(ctx:PrerenderContext) : void {
		const queue = ctx.queue;
		const xf = ctx.transform;
		const x = xf.x1;
		const y = xf.y1;
		const z = xf.z1;
		const scale = ctx.drawScale;

		const frontZ = xf.z1 + this.prism.maxZ;
		const backZ  = xf.z1 + this.prism.minZ;
		const shape = this.prism.shape;

		queue.addSurface(
			frontZ,
			(drawCtx) => {
				const ctx2d = drawCtx.ctx2d;
				ctx2d.fillStyle = this.color;
				ctx2d.beginPath();
				shapeToPath(shape, xf, ctx2d);
				ctx2d.fill();
			}
		);
		const sopl = ctx.shadowConfig.offsetPerLayer;
		const shadowVolume = {
			bounds: {
				minX: -Infinity, minY: -Infinity, minZ: -Infinity,
				maxX: +Infinity, maxY: +Infinity, maxZ: z,
			},
			draw(this:ShadowVolume, drawCtx:ShadowDrawContext) {
				const frontZDist = Math.max(0, frontZ - drawCtx.surfaceZ);
				const  backZDist = Math.max(0,  backZ - drawCtx.surfaceZ);
				SCRATCH_VECTOR.x = frontZDist * sopl.x * scale;
				SCRATCH_VECTOR.y = frontZDist * sopl.y * scale;
				const frontXf = xf2dutil.multiply(
					xf2dutil.fromTranslation(SCRATCH_VECTOR),
					xf,
				);
				SCRATCH_VECTOR.x = backZDist * sopl.x * scale;
				SCRATCH_VECTOR.y = backZDist * sopl.y * scale;
				const backXf = xf2dutil.multiply(
					xf2dutil.fromTranslation(SCRATCH_VECTOR),
					xf,
				);
				const shadowShape = shapeHullish(shape, frontXf, backXf);
				const ctx2d = drawCtx.ctx2d;
				ctx2d.beginPath();
				shapeToPath(shadowShape, xf2dutil.IDENTITY, ctx2d);
				ctx2d.fill();
				++renderStats.fullyDrawnShadowCount;
			}
		};
		shadowVolume.draw = shadowVolume.draw.bind(shadowVolume);
		queue.addShadowVolume(0, shadowVolume);
	}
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
interface ShadowDemoSceneGraphNode extends SGNode {
	payloadPrerenderable? : Prerenderable;
	payloadBounds? : AABB3D<WorldUnit>;
	velocity? : Vector3D<WorldUnit>;
	prerender?(ctx:PrerenderContext) : void;
}

function renderableSceneGraphNode(renderable:Prerenderable&{bounds:AABB3D<WorldUnit>} ) : ShadowDemoSceneGraphNode {
	return {
		payloadPrerenderable: renderable,
		payloadBounds: renderable.bounds,
		children: [],
	}
}

function getSceneGraphNodeLeafBounds<O,OID>(node:ShadowDemoSceneGraphNode) {
	if( node.payloadBounds ) return node.payloadBounds;
	return aabb3dutil.NULL;
}

const MY_AABB_MUNGER = new aabb3dutil.AABB3DMunger();

function prerenderSceneGraph(node:ShadowDemoSceneGraphNode, ctx:PrerenderContext) {
	const maxBounds = getSceneGraphNodeMaxBounds(node, getSceneGraphNodeLeafBounds);
	const clip = ctx.clipRect;
	MY_AABB_MUNGER.clear();
	MY_AABB_MUNGER.xf0 = ctx.transform;
	MY_AABB_MUNGER.growToIncludeXf0TimesAabb(maxBounds);
	
	if( !aabb2dutil.intersects(clip, MY_AABB_MUNGER.aabb) ) return;
	
	if( node.payloadPrerenderable ) {
		node.payloadPrerenderable.prerender(ctx);
	}
	
	if( node.children.length > 0 ) {
		const originalXf = ctx.transform;
		for( const edge of node.children ) {
			ctx.transform = xf3dutil.multiply(originalXf, edge.transform);
			prerenderSceneGraph(edge.node, ctx);
		}
		ctx.transform = originalXf;
	}
}

const SOME_COLORS = ['orange','teal','blue','silver','white','red','purple'];

function generateScene() : ShadowDemoSceneGraphNode {
	const g : ShadowDemoSceneGraphNode = {
		children: [],
	};
	g.children.push({
		transform: xf3dutil.IDENTITY,
		node: renderableSceneGraphNode(new PrismRenderable({
			shape: generateShape({outerRadius: 15}),
			maxZ: 0,
			minZ: -1,
		}, SOME_COLORS[0])),
	});
	for( let i=0; i<80; ++i ) {
		const layer = Math.floor(1 + Math.random() * 3);
		g.children.push({
			transform: xf3dutil.fromTranslation({
				x: Math.random() * 20 - 10,
				y: Math.random() * 20 - 10,
				z: layer,
			}),
			node: renderableSceneGraphNode(new PrismRenderable({
				shape: generateShape({outerRadius: 2 + Math.random() * 3}),
				maxZ: 0,
				minZ: -1,
			}, SOME_COLORS[layer]))
		});
	}
	return g;
}

function parseQueryString(qs:string) : Map<string,string> {
	const parts = qs.split('&');
	const params = new Map<string,string>();
	for( const part of parts ) {
		const kv = part.split('=', 2);
		if( kv.length == 2 ) {
			params.set(decodeURIComponent(kv[0]), decodeURIComponent(kv[1]));
		}
	}
	return params;
}

/**
 * Q: Please describe the algorithm you wish to demonstrate
 * 
 * In order to draw a bunch of objects with shadows,
 * where objects may exist on multiple planes and therefore
 * must be able to have shadows at different distances
 * 
 * Objects are rendered in two passes:
 * - Any object that is suspected to contribute to the resulting image
 *   is asked to draw itself and its shadows by adding rendering callbacks to a list.
 *   Each primitive knows whether it's a shadow or a surface and its layer number.
 * - Each pair of layers is drawn
 *   - Shadow layer
 *     - Start with a transparent image
 *     - Draw shadows as solid black
 *     - Blur if you want that
 *   - Surface layer
 *     - Start with a transparent image
 *     - Draw the surfaces
 *     - Draw shadow layer with opacity = whatever intensity you want shadows to be
 *   - Overlay layer onto result
 * 
 * Obviously thie number of times each pixel is visited grows with the number of layers,
 * so it would be good to keep that number small.
 */
export function doShadowDemo(canv:HTMLCanvasElement) {
	console.log("Hello, world!");
	
	const surfaceCanvas = document.createElement("canvas");
	surfaceCanvas.style.imageRendering = 'pixelated'; // Shouldn't matter because the canvas is never drawn to the page!

	const shadowCanvas = document.createElement("canvas");
	shadowCanvas.style.imageRendering = 'pixelated'; // Shouldn't matter because the canvas is never drawn to the page!

	function setCanvasSize(canv:HTMLCanvasElement, width:number, height:number) {
		if( canv.width != width ) canv.width = width;
		if( canv.height != height ) canv.height = height;
	}

	const shadowIntensity = 0.5;

	const scene = generateScene();
	const queue = new ARenderItemQueue();

	let previousRenderDuration = 0;

	const prerenderContext : PrerenderContext = {
		clipRect: aabb3dutil.empty(),
		transform: xf3dutil.IDENTITY,
		drawScale: 1,
		shadowConfig: {
			offsetPerLayer: { x: 1, y: 1, },
			layers: [0, 1, 2, 3, 4],
		},
		queue
	};
	const drawContext : Partial<ShadowDrawContext> = {
		clipRect: prerenderContext.clipRect,
	};
	function drawContextFor(ctx2d:CanvasRenderingContext2D) : DrawContext {
		drawContext.ctx2d = ctx2d;
		return drawContext as DrawContext;
	}
	function shadowDrawContextFor(ctx2d:CanvasRenderingContext2D, surfaceZ:number) : ShadowDrawContext {
		drawContext.ctx2d = ctx2d;
		drawContext.surfaceZ = surfaceZ;
		return drawContext as ShadowDrawContext;
	}

	function getHashParams() {
		let ha = window.location.hash;
		if( ha.startsWith('#') ) ha = ha.substring(1);
		return parseQueryString(ha);
	}

	let hashParams = getHashParams();

	function render(paintArg:PaintArg) {
		renderParams.maxOverlapBeforeSplittingShadows = +(hashParams.get("mobss") ?? 999999);
		renderParams.smoothingEnabled = parseBoolean(hashParams.get("smoothing-enabled"), false);

		const previousRenderStartTime = renderStats.startTime;
		renderStats.reset();
		renderStats.startTime = performance.now();

		const surfaceCtx = surfaceCanvas.getContext('2d');
		const shadowCtx = shadowCanvas.getContext('2d');
		const mainCtx = canv.getContext('2d');

		prerenderContext.clipRect.minX = 0;
		prerenderContext.clipRect.minY = 0;
		prerenderContext.clipRect.maxX = canv.width;
		prerenderContext.clipRect.maxY = canv.height;
		prerenderContext.transform = xf3dutil.multiply(
			xf3dutil.fromScale({x:paintArg.scale, y:paintArg.scale, z:1}),
			xf3dutil.fromTranslation({
				x: -paintArg.topLeftPosition.x,
				y: -paintArg.topLeftPosition.y,
				z: 0,
			}),
		)
		prerenderContext.drawScale = paintArg.scale;
		prerenderContext.shadowConfig.offsetPerLayer.x = +(hashParams.get("shadow-offset-x") ?? 0.5);
		prerenderContext.shadowConfig.offsetPerLayer.y = +(hashParams.get("shadow-offset-y") ?? 1);
		
		queue.clear();
		prerenderSceneGraph(scene, prerenderContext);
		const layers = queue.getLayerRenderLists();

		if( surfaceCtx && shadowCtx && mainCtx ) {
			mainCtx.imageSmoothingEnabled = renderParams.smoothingEnabled;
			surfaceCtx.imageSmoothingEnabled = renderParams.smoothingEnabled;
			shadowCtx.imageSmoothingEnabled = renderParams.smoothingEnabled;

			//mainCtx.fillStyle = '#080000';
			//mainCtx.fillRect(0, 0, canv.width, canv.height);
			mainCtx.clearRect(0, 0, canv.width, canv.height);
			// Could draw a background or whatever at this point
			
			for( const layer of layers ) {
				if( layer.surfaces.length > 0 ) {
					// Draw shadows
					shadowCtx.globalCompositeOperation = 'source-over';
					shadowCtx.fillStyle = 'white';
					shadowCtx.fillRect(0,0,shadowCanvas.width,shadowCanvas.height);
					shadowCtx.fillStyle = '#546';
					// Shadows shouldn't accumulate
					shadowCtx.globalCompositeOperation = 'darken';
					for( const drawCb of layer.shadows ) drawCb(shadowDrawContextFor(shadowCtx, layer.z));

					// Draw surfaces
					surfaceCtx.clearRect(0,0,surfaceCanvas.width,surfaceCanvas.height);
					surfaceCtx.globalCompositeOperation = 'source-over';
					for( const drawCb of layer.surfaces ) drawCb(drawContextFor(surfaceCtx));

					// Crop the shadow layer to the opaque parts of the surface layer.
					// I expected multiply to do this (it would work if alpha was multiplied)
					// but it does not, so extra step.
					shadowCtx.globalCompositeOperation = 'destination-in';
					shadowCtx.drawImage(surfaceCanvas, 0, 0);

					// Apply shadows to surfaces
					surfaceCtx.globalCompositeOperation = 'multiply';
					surfaceCtx.drawImage(shadowCanvas, 0, 0);

					// Composite shaded surfaces onto main context
					mainCtx.drawImage(surfaceCanvas, 0, 0);
				}

				// Lights can be drawn directly onto main context
				if( layer.lights.length > 0 ) {
					mainCtx.save();
					mainCtx.globalCompositeOperation = 'lighter'; // Not perfact since lower layer needs to be opaque, but it usually will be
					for( const drawCb of layer.lights ) drawCb(drawContextFor(mainCtx));
					mainCtx.restore();
				}
			}

			mainCtx.fillStyle = 'white';
			const messages = [
				`Frame interval: ${renderStats.startTime - previousRenderStartTime}ms`,
				`Render duration: ${previousRenderDuration}ms`,
				`Size: ${canv.width} x ${canv.height}; mobss: ${renderParams.maxOverlapBeforeSplittingShadows}`,
				`Shadows drawn fully: ${renderStats.fullyDrawnShadowCount}`,
				`Smoothing enabledd: ${renderParams.smoothingEnabled}`,
			];

			let messY = 20;
			for( const mess of messages ) {
				mainCtx.fillText(mess, 10, messY);
				messY += 20;
			}
		}

		renderStats.endTime = performance.now();
		previousRenderDuration = renderStats.endTime - renderStats.startTime;
		//console.log(`Rendering took ${previousRenderDuration} ms`);
	}

	const worldViewCanvasManager = new WorldViewCanvasManager(canv);
	worldViewCanvasManager.initializeInputHandlers();
	worldViewCanvasManager.scale = +(hashParams.get("scale") ?? "24");
	worldViewCanvasManager.prepaint = function(this:WorldViewCanvasManager) {
		hashParams = getHashParams();
		const canvas = this.canvas;
		const pixelSize = +(hashParams.get("pixel-size") ?? "2");
		const targetWidth = Math.floor(canvas.clientWidth / pixelSize);
		const targetHeight = Math.floor(canvas.clientHeight / pixelSize);
		this.setCanvasSize(targetWidth, targetHeight);
		setCanvasSize(surfaceCanvas, targetWidth, targetHeight);
		setCanvasSize(shadowCanvas, targetWidth, targetHeight);
		
		//console.log(`prepaint!  ${canvas.width} x ${canvas.height}`);
		this.setFocuxPixel(
			Math.floor(canvas.width / 2),
			Math.floor(canvas.height / 2)
		);
	}
	worldViewCanvasManager.paint = (paintArg:PaintArg) => {
		render(paintArg);

		for( const edge of scene.children ) {
			edge.node.velocity = vec3dutil.normalize({
				x: (edge.node.velocity?.x ?? 0) + Math.random() - 0.5 - edge.transform.x1 / 10000,
				y: (edge.node.velocity?.y ?? 0) + Math.random() - 0.5 - edge.transform.y1 / 10000,
				z: 0,
			});
			edge.transform = xf3dutil.multiply(
				xf3dutil.fromTranslation({
					x: edge.transform.x1 + edge.node.velocity.x / 20,
					y: edge.transform.y1 + edge.node.velocity.y / 20,
					z: edge.transform.z1
				}),
				xf3dutil.fromAxisAngle(
					{x:0, y:0, z:1},
					edge.transform.x1 + edge.transform.y1
				)
			);
		}
		scene.maxBounds = undefined;
		setTimeout(() => {
			worldViewCanvasManager.requestRepaint();
		}, 1);
	}
	globalThis.addEventListener("resize", () => {
		console.log("onresize");
		worldViewCanvasManager.prepaint();
	});
	document.addEventListener("load", () => {
		console.log("onload");
		worldViewCanvasManager.prepaint();
	});
	setTimeout(() => {
		worldViewCanvasManager.requestRepaint();
	}, 1);
}
