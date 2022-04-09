/// <reference no-default-lib="true"/>
/// <reference lib="es2021"/>
/// <reference lib="dom"/>
// /// <reference lib="deno.ns"/>

import { TransformationMatrix2D, Vector3D, AABB2D, AABB3D } from 'SGP0019PACKAGES/tdvectormath@0.1/types.ts';
import * as xf2dutil from 'SGP0019PACKAGES/tdvectormath@0.1/matrix2dutil.ts';
import * as aabb3dutil from 'SGP0019PACKAGES/tdvectormath@0.1/aabb3dutil.ts';
import * as aabb2dutil from 'SGP0019PACKAGES/tdvectormath@0.1/aabb2dutil.ts';

import {
	ZERO_VECTOR,
} from 'SGP0019PACKAGES/tdvectormath@0.1/vector3dutil.ts';
import { WorldViewCanvasManager, PaintArg } from 'SGP0019PACKAGES/sgweb@0.1/gui/WorldViewCanvas.ts';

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

/*
class CubeShadowVolume implements ShadowVolume {
	cubeBounds : AABB3D<CanvasPixel> = emptyAabb3d();
	bounds : AABB3D<CanvasPixel> = emptyAAbb3d();
	fix(lightVec:Vec) {

	}

	draw(this:this, ctx:ShadowDrawContext) : void;
}
*/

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
		this.#getLayer(layer).surfaces.push(cb);
	}
	addLight(layer:number, cb:DrawCallback) : void {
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

	position: Vector3D<CanvasPixel>;
	scale: number;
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
	edgeDrawnShadowCount: 0,
	shadowRectCount: 0,
	shadowPixelCount: 0,
	startTime: 0,
	endTime: 0,
	reset() {
		this.startTime = 0;
		this.endTime = 0;
		this.edgeDrawnShadowCount = 0;
		this.fullyDrawnShadowCount = 0;
		this.shadowRectCount = 0;
		this.shadowPixelCount = 0;
	}
};

function fillShadowRect(ctx:DrawContext, x0:number, y0:number, w:number, h:number) {
	const renderBounds = ctx.clipRect;
	const x1 = Math.min(ctx.clipRect.maxX, x0+w)
	const y1 = Math.min(renderBounds.maxY, y0+h)
	x0 = Math.max(renderBounds.minX, x0);
	y0 = Math.max(renderBounds.minY, y0);
	if( x1 > x0 && y1 > y0 ) {
		w = x1-x0;
		h = y1-y0;
		ctx.ctx2d.fillRect(x0, y0, w, h);
		renderStats.shadowRectCount += 1;
		renderStats.shadowPixelCount += w*h;
	}
}

class RectRenderable implements Prerenderable {
	bounds : AABB3D<WorldUnit>;

	constructor(protected width:number, protected height:number, protected color:string) {
		this.bounds = {
			minX: -width/2, minY: -height/2, minZ: -0.5,
			maxX: +width/2, maxY: +height/2, maxZ: +0.5,
		}
	}

	prerender(ctx:PrerenderContext) : void {
		const pos = ctx.position;
		const queue = ctx.queue;
		const x = pos.x, y = pos.y, z = pos.z, scale = ctx.scale;
		
		const layer = Math.ceil(z);
		const drawX0 = Math.floor(x - scale * this.width/2);
		const drawY0 = Math.floor(y - scale * this.height/2);
		const drawWidth = Math.ceil(scale * this.width);
		const drawHeight = Math.ceil(scale * this.height);
		const drawX1 = drawX0 + drawWidth;
		const drawY1 = drawY0 + drawHeight;
		queue.addSurface(
			layer,
			(drawCtx) => {
				const ctx2d = drawCtx.ctx2d;
				ctx2d.fillStyle = this.color;
				ctx2d.strokeStyle = '#000';
				ctx2d.fillRect(
					drawX0, drawY0,
					drawWidth, drawHeight,
				)
				/*
				ctx.strokeRect(
					position.x - position.scale * this.width/2,
					position.y - position.scale * this.height/2,
					position.scale * this.width,
					position.scale * this.height,
				)
				*/
			}
		);
		const shadowVolume = {
			bounds: {
				minX: -Infinity, minY: -Infinity, minZ: -Infinity,
				maxX: +Infinity, maxY: +Infinity, maxZ: z,
			},
			draw(this:ShadowVolume, drawCtx:ShadowDrawContext) {
				const zDist = this.bounds.maxZ - drawCtx.surfaceZ;
				const shadX0 = Math.floor(drawX0 + scale * (ctx.shadowConfig.offsetPerLayer.x * zDist));
				const shadY0 = Math.floor(drawY0 + scale * (ctx.shadowConfig.offsetPerLayer.y * zDist));
				const shadX1 = shadX0 + drawWidth;
				const shadY1 = shadY0 + drawHeight;
				// If lots of overlap, draw two separate rectangles
				let vertShadY0, vertShadY1, horizShadX0, horizShadX1, horizShadY0, horizShadY1;
				if( shadY0 > drawY0 ) {
					horizShadY0 = shadY0;
					horizShadY1 = drawY1;
					vertShadY0 = drawY1;
					vertShadY1 = shadY1;
				} else {
					vertShadY0 = shadY0;
					vertShadY1 = drawY0;							
					horizShadY0 = drawY0;
					horizShadY1 = shadY1;
				}
				if( shadX0 > drawX0 ) {
					horizShadX0 = drawX1;
					horizShadX1 = shadX1;
				} else {
					horizShadX0 = shadX0;
					horizShadX1 = drawX0;
				}
				fillShadowRect(drawCtx, shadX0, vertShadY0, drawWidth, vertShadY1-vertShadY0);
				fillShadowRect(drawCtx, horizShadX0, horizShadY0, horizShadX1-horizShadX0, horizShadY1-horizShadY0);
				++renderStats.edgeDrawnShadowCount;
			}
		};
		shadowVolume.draw = shadowVolume.draw.bind(shadowVolume);
		queue.addShadowVolume(0, shadowVolume);
	}
}

interface SceneGraphEdge<Node> {
	position : Vector3D<WorldUnit>;
	scale : number;
	node : Node;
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
interface SceneGraphNode<O, OID> {
	payload? : O;
	payloadId? : OID;
	payloadPrerenderable? : Prerenderable;
	payloadBounds? : AABB3D<WorldUnit>;
	
	children : SceneGraphEdge<this>[];

	/**
	 * Maximum bounds of the object at this node.
	 * Undefined if not yet calculated.
	 */
	maxBounds? : AABB3D<WorldUnit>;
	prerender?(ctx:PrerenderContext) : void;
}

function renderableSceneGraphNode<O,OID>(renderable:Prerenderable&{bounds:AABB3D<WorldUnit>} ) : SceneGraphNode<O, OID> {
	return {
		payloadPrerenderable: renderable,
		payloadBounds: renderable.bounds,
		children: [],
	}
}

function getSceneGraphNodeMaxBounds<O, OID>(node:SceneGraphNode<O, OID>) : AABB3D<WorldUnit> {
	if( node.maxBounds ) return node.maxBounds;

	const maxBounds = node.maxBounds = aabb3dutil.empty();
	if(node.payloadBounds) aabb3dutil.union(maxBounds, node.payloadBounds, ZERO_VECTOR, 1, maxBounds);
	for(const edge of node.children) {
		aabb3dutil.union(maxBounds, getSceneGraphNodeMaxBounds(edge.node), edge.position, edge.scale, maxBounds);
	}
	return maxBounds;
}

function prerenderSceneGraph<O,OID>(node:SceneGraphNode<O, OID>, ctx:PrerenderContext) {
	const maxBounds = getSceneGraphNodeMaxBounds(node);
	const pos = ctx.position;
	const scale = ctx.scale;
	const clip = ctx.clipRect;
	if( !aabb2dutil.intersects(clip, maxBounds, pos, scale) ) return;
	
	if( node.payloadPrerenderable ) {
		node.payloadPrerenderable.prerender(ctx);
	}

	if( node.children.length > 0 ) {
		const x = pos.x;
		const y = pos.y;
		const z = pos.z;
		const scale = ctx.scale;
		for( const edge of node.children ) {
			pos.x = x + edge.position.x * scale;
			pos.y = y + edge.position.y * scale,
			pos.z = z + edge.position.z,
			ctx.scale *= edge.scale;
			prerenderSceneGraph(edge.node, ctx);
		}
	}
}

const SOME_COLORS = ['orange','teal','blue','silver','white','red','purple'];

function generateScene() : SceneGraphNode<void,void> {
	const g : SceneGraphNode<void,void> = {
		children: [],
	};
	g.children.push({
		position: {
			x: 0, y: 0, z: 0,
		},
		scale: 1,
		node: renderableSceneGraphNode(new RectRenderable(20, 20, SOME_COLORS[0])),
	});
	for( let i=0; i<80; ++i ) {
		const layer = Math.floor(1 + Math.random() * 3);
		g.children.push({
			position: {
				x: Math.random() * 20 - 10,
				y: Math.random() * 20 - 10,
				z: layer,
			},
			scale: 1,
			node: renderableSceneGraphNode(new RectRenderable(2 + Math.floor(Math.random()*3), 2 + Math.floor(Math.random()*3), SOME_COLORS[layer]))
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
		position: {x:0, y:0, z:0},
		scale: 1,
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
		prerenderContext.position.x = -paintArg.topLeftPosition.x * paintArg.scale;
		prerenderContext.position.y = -paintArg.topLeftPosition.y * paintArg.scale;
		prerenderContext.position.z = 0;
		prerenderContext.scale = paintArg.scale;
		prerenderContext.shadowConfig.offsetPerLayer.x = +(hashParams.get("shadow-offset-x") ?? 0.5);
		prerenderContext.shadowConfig.offsetPerLayer.y = +(hashParams.get("shadow-offset-y") ?? 1);
		
		queue.clear();
		prerenderSceneGraph(scene, prerenderContext);
		const layers = queue.getLayerRenderLists();

		if( surfaceCtx && shadowCtx && mainCtx ) {
			mainCtx.imageSmoothingEnabled = renderParams.smoothingEnabled;
			surfaceCtx.imageSmoothingEnabled = renderParams.smoothingEnabled;
			shadowCtx.imageSmoothingEnabled = renderParams.smoothingEnabled;

			mainCtx.fillStyle = 'darkred';
			mainCtx.fillRect(0, 0, canv.width, canv.height);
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
				`Shadows drawn fully: ${renderStats.fullyDrawnShadowCount}, shadows drawn fragmented: ${renderStats.edgeDrawnShadowCount}`,
				`Total shadow rectangles: ${renderStats.shadowRectCount}`,
				`Total shadow pixels: ${renderStats.shadowPixelCount}`,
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
			edge.position = {
				x: edge.position.x + Math.random() - 0.5,
				y: edge.position.y + Math.random() - 0.5,
				z: edge.position.z
			};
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
