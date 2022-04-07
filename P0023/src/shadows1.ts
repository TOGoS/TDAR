/// <reference no-default-lib="true"/>
/// <reference lib="es2021"/>
/// <reference lib="dom"/>
// /// <reference lib="deno.ns"/>

const UNIT_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/unit");

type CanvasPixel = number & { [UNIT_SYMBOL]?: "canvas-pixel" };
type ClientPixel = number & { [UNIT_SYMBOL]?: "client-pixel" };
type WorldUnit   = number & { [UNIT_SYMBOL]?: "world-unit" };

interface Vector3D<T> {
	x: T;
	y: T;
	z: T;
}

type DrawCallback = (ctx:CanvasRenderingContext2D) => void;

interface ShadowConfig {
	offsetPerLayer: { x:number, y: number }, // Before scaling
	layers: number[],
}

interface RenderItemQueue {
	addSurface(layer:number, cb:DrawCallback) : void;
	addShadow(layer:number, cb:DrawCallback) : void;
	addLight(layer:number, cb:DrawCallback) : void;
}

/*
interface ARIQrderedRenderItem {
	order: number,
	draw: DrawCallback,
}
*/
interface LayerRenderList {
	shadows: DrawCallback[],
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
			shadows: [],
			surfaces: [],
			lights: [],
		};
		this.#layers.set(index, layer);
		this.#layerCount = Math.max(this.#layerCount, index+1);
		return layer;
	}

	addShadow(layer:number, cb:DrawCallback) : void {
		this.#getLayer(layer).shadows.push(cb);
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
	position: Vector3D<CanvasPixel>;
	scale: number;
	shadowConfig: ShadowConfig;

	queue: RenderItemQueue;
}

interface Prerenderable {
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
const renderBounds = {
	minX: 0, minY: 0, maxX: 0, maxY: 0,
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

function fillShadowRect(ctx:CanvasRenderingContext2D, x0:number, y0:number, w:number, h:number) {
	const x1 = Math.min(renderBounds.maxX, x0+w)
	const y1 = Math.min(renderBounds.maxY, y0+h)
	x0 = Math.max(renderBounds.minX, x0);
	y0 = Math.max(renderBounds.minY, y0);
	if( x1 > x0 && y1 > y0 ) {
		w = x1-x0;
		h = y1-y0;
		ctx.fillRect(x0, y0, w, h);
		renderStats.shadowRectCount += 1;
		renderStats.shadowPixelCount += w*h;
	}
}

class RectRenderable implements Prerenderable {
	constructor(protected width:number, protected height:number, protected color:string) {}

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
			(ctx) => {
				ctx.fillStyle = this.color;
				ctx.strokeStyle = '#000';
				ctx.fillRect(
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
		for( const l of ctx.shadowConfig.layers ) {
			if( l < z ) {
				const zDist = (z - l);
				//console.log(`${this.color} object at z = ${position.z} drawing shadow onto layer ${l}; zDist = ${zDist}, pixel offset = ${position.scale * shadowConfig.offsetPerLayer.x * zDist}`);
				/*queue.addSurface(layer, (ctx) => {
					ctx.strokeStyle = 'white';
					ctx.strokeRect(
						position.x + position.scale * (shadowConfig.offsetPerLayer.x * zDist - this.width/2),
						position.y + position.scale * (shadowConfig.offsetPerLayer.y * zDist - this.height/2),
						position.scale * this.width,
						position.scale * this.height,
					)
				});
				*/
				queue.addShadow(l, (ctx2d) => {
					const shadX0 = Math.floor(x + scale * (ctx.shadowConfig.offsetPerLayer.x * zDist - this.width/2));
					const shadY0 = Math.floor(y + scale * (ctx.shadowConfig.offsetPerLayer.y * zDist - this.height/2));
					const shadX1 = shadX0 + drawWidth;
					const shadY1 = shadY0 + drawHeight;
					const overlapArea = areaOfRectangleOverlap(
						drawX0, drawY0, drawX1, drawY1,
						shadX0, shadY0, shadX1, shadY1,
					);
					/*if( Math.random() < 0.01 ) {
						console.log(`overlap area: ${overlapArea}; mobss: ${renderParams.maxOverlapBeforeSplittingShadows}`);
					}*/
					if( overlapArea > renderParams.maxOverlapBeforeSplittingShadows ) { // shrugly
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
						fillShadowRect(ctx2d, shadX0, vertShadY0, drawWidth, vertShadY1-vertShadY0);
						fillShadowRect(ctx2d, horizShadX0, horizShadY0, horizShadX1-horizShadX0, horizShadY1-horizShadY0);
						++renderStats.edgeDrawnShadowCount;
					} else {
						fillShadowRect(ctx2d, shadX0, shadY0, drawWidth, drawHeight);
						++renderStats.fullyDrawnShadowCount;
					}
				});
			}
		}
	}
}

class RenderableGroup implements Prerenderable {
	public items : {
		position: {x:number, y:number, z:number},
		node: Prerenderable,
	}[] = [];

	prerender(ctx:PrerenderContext) : void {
		const pos = ctx.position;
		const x = pos.x;
		const y = pos.y;
		const z = pos.z;
		const scale = ctx.scale;
		for( const item of this.items ) {
			pos.x = x + item.position.x * scale;
			pos.y = y + item.position.y * scale,
			pos.z = z + item.position.z,
			item.node.prerender(ctx);
		}
	}
}

const SOME_COLORS = ['orange','teal','blue','silver','white','red','purple'];

function pickOne<T>(items:T[]) : T {
	return items[Math.floor(Math.random()*items.length)];
}

function generateScene() : RenderableGroup {
	const g = new RenderableGroup();
	g.items.push({
		position: {
			x: 0, y: 0, z: 0,
		},
		node: new RectRenderable(20, 20, SOME_COLORS[0])
	});
	for( let i=0; i<80; ++i ) {
		const layer = Math.floor(1 + Math.random() * 3);
		g.items.push({
			position: {
				x: Math.random() * 20 - 10,
				y: Math.random() * 20 - 10,
				z: layer,
			},
			node: new RectRenderable(2 + Math.floor(Math.random()*3), 2 + Math.floor(Math.random()*3), SOME_COLORS[layer])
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

	const layerCanvas = document.createElement("canvas");
	layerCanvas.style.imageRendering = 'pixelated'; // Shouldn't matter because the canvas is never drawn to the page!

	const shadowCanvas = document.createElement("canvas");
	shadowCanvas.style.imageRendering = 'pixelated'; // Shouldn't matter because the canvas is never drawn to the page!

	const shadowIntensity = 0.5;

	const scene = generateScene();
	const queue = new ARenderItemQueue();

	let previousRenderDuration = 0;

	const prerenderContext : PrerenderContext = {
		position: {x:0, y:0, z:0},
		scale: 1,
		shadowConfig: {
			offsetPerLayer: { x: 1, y: 1, },
			layers: [0, 1, 2, 3, 4],
		},
		queue
	};

	function render() {
		let ha = window.location.hash;
		if( ha.startsWith('#') ) ha = ha.substring(1);
		const hashParams = parseQueryString(ha);

		renderParams.maxOverlapBeforeSplittingShadows = +(hashParams.get("mobss") ?? 999999);
		renderParams.smoothingEnabled = parseBoolean(hashParams.get("smoothing-enabled"), false);
		const scale = +(hashParams.get("scale") ?? "24");

		const previousRenderStartTime = renderStats.startTime;
		renderStats.reset();
		renderStats.startTime = performance.now();

		const aspectRatio = canv.clientWidth / canv.clientHeight;
		const targetHeight = Math.min(canv.clientHeight, +(hashParams.get("max-height") ?? 768));
		const targetWidth = Math.floor(targetHeight * aspectRatio);

		if( canv.width != targetWidth || canv.height != targetHeight ) {
			canv.width = targetWidth;
			canv.height = targetHeight;
		
			layerCanvas.width = targetWidth;
			layerCanvas.height = targetHeight;
		
			shadowCanvas.width = targetWidth;
			shadowCanvas.height = targetHeight;
		}

		renderBounds.minX = 0;
		renderBounds.minY = 0;
		renderBounds.maxX = targetWidth;
		renderBounds.maxY = targetHeight;

		const layerCtx = layerCanvas.getContext('2d');
		const shadowCtx = shadowCanvas.getContext('2d');
		const mainCtx = canv.getContext('2d');

		prerenderContext.position.x = canv.width/2;
		prerenderContext.position.y = canv.height/2;
		prerenderContext.position.z = 0;
		prerenderContext.scale = scale;
		prerenderContext.shadowConfig.offsetPerLayer.x = +(hashParams.get("shadow-offset-x") ?? 0.5);
		prerenderContext.shadowConfig.offsetPerLayer.y = +(hashParams.get("shadow-offset-y") ?? 1);
		
		queue.clear();
		scene.prerender(prerenderContext);
		const layers = queue.getLayerRenderLists();

		if( layerCtx && shadowCtx && mainCtx ) {
			mainCtx.imageSmoothingEnabled = renderParams.smoothingEnabled;
			layerCtx.imageSmoothingEnabled = renderParams.smoothingEnabled;
			shadowCtx.imageSmoothingEnabled = renderParams.smoothingEnabled;

			mainCtx.fillStyle = 'darkred';
			mainCtx.fillRect(0, 0, canv.width, canv.height);
			// Could draw a background or whatever at this point

			for( const layer of layers ) {
				if( layer.surfaces.length > 0 ) {
					// Draw shadows
					shadowCtx.clearRect(0,0,shadowCanvas.width,shadowCanvas.height);
					shadowCtx.fillStyle = 'black';
					shadowCtx.globalCompositeOperation = 'darken';
					for( const drawCb of layer.shadows ) drawCb(shadowCtx);

					// Draw surfaces
					layerCtx.clearRect(0,0,layerCanvas.width,layerCanvas.height);
					for( const drawCb of layer.surfaces ) drawCb(layerCtx);

					// Apply shadows to surfaces
					layerCtx.save();	
					layerCtx.globalCompositeOperation = 'source-atop';
					layerCtx.globalAlpha = shadowIntensity;
					layerCtx.drawImage(shadowCanvas, 0, 0);
					layerCtx.restore();

					// Composite shaded surfaces onto main context
					mainCtx.drawImage(layerCanvas, 0, 0);
				}

				// Lights can be drawn directly onto main context
				if( layer.lights.length > 0 ) {
					mainCtx.save();
					mainCtx.globalCompositeOperation = 'lighter'; // Not perfact since lower layer needs to be opaque, but it usually will be
					for( const drawCb of layer.lights ) drawCb(mainCtx);
					mainCtx.restore();
				}
			}

			mainCtx.fillStyle = 'white';
			const messages = [
				`Frame interval: ${renderStats.startTime - previousRenderStartTime}ms`,
				`Render duration: ${previousRenderDuration}ms`,
				`Size: ${targetWidth} x ${targetHeight}; mobss: ${renderParams.maxOverlapBeforeSplittingShadows}`,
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
		console.log(`Rendering took ${previousRenderDuration} ms`);
	}

	requestAnimationFrame(() => renderAndUpdate());

	function renderAndUpdate() {
		render();

		for( const item of scene.items ) {
			item.position = {
				x: item.position.x + Math.random() - 0.5,
				y: item.position.y + Math.random() - 0.5,
				z: item.position.z
			};
		}

		setTimeout(() => {
			requestAnimationFrame(() => renderAndUpdate());
		}, 1);
	}
}
