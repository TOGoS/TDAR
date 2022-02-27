/// <reference no-default-lib="true"/>
/// <reference lib="es2021"/>
/// <reference lib="dom"/>

type DrawCallback = (ctx:CanvasRenderingContext2D) => void;

interface PositionAndScale {
	x: number,
	y: number,
	z: number,
	scale: number,
}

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

interface Renderable {
	render(position:PositionAndScale, shadowConfig:ShadowConfig, queue:RenderItemQueue) : void;
}

class RectDrawable implements Renderable {
	constructor(protected width:number, protected height:number, protected color:string) {}
	render(position:PositionAndScale, shadowConfig:ShadowConfig, queue:RenderItemQueue) : void {
		const layer = Math.ceil(position.z);
		queue.addSurface(
			layer,
			(ctx) => {
				ctx.fillStyle = this.color;
				ctx.strokeStyle = '#000';
				ctx.fillRect(
					Math.floor(position.x - position.scale * this.width/2),
					Math.floor(position.y - position.scale * this.height/2),
					Math.ceil(position.scale * this.width),
					Math.ceil(position.scale * this.height),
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
		for( const l of shadowConfig.layers ) {
			if( l < position.z ) {
				const zDist = (position.z - l);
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
				queue.addShadow(l, (ctx) => {
					ctx.fillRect(
						Math.floor(position.x + position.scale * (shadowConfig.offsetPerLayer.x * zDist - this.width/2)),
						Math.floor(position.y + position.scale * (shadowConfig.offsetPerLayer.y * zDist - this.height/2)),
						Math.ceil(position.scale * this.width),
						Math.ceil(position.scale * this.height),
					)	
					/*
					ctx.fillRect(
						position.x + position.scale * (shadowConfig.offsetPerLayer.x * zDist - this.width/2),
						position.y + position.scale * (shadowConfig.offsetPerLayer.y * zDist - this.height/2),
						position.scale * this.width,
						position.scale * this.height,
					)
					*/
				});
			}
		}
	}
}

class RenderableGroup implements Renderable {
	public items : {
		position: {x:number, y:number, z:number},
		renderable: Renderable,
	}[] = [];

	render(position:PositionAndScale, shadowConfig:ShadowConfig, queue:RenderItemQueue) : void {
		for( const item of this.items ) {
			const itemRenderPosition = {
				x: position.x + item.position.x * position.scale,
				y: position.y + item.position.y * position.scale,
				z: position.z + item.position.z,
				scale: position.scale,
			};
			item.renderable.render(itemRenderPosition, shadowConfig, queue);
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
		renderable: new RectDrawable(20, 20, SOME_COLORS[0])
	});
	for( let i=0; i<80; ++i ) {
		const layer = Math.floor(1 + Math.random() * 5);
		g.items.push({
			position: {
				x: Math.random() * 20 - 10,
				y: Math.random() * 20 - 10,
				z: layer,
			},
			renderable: new RectDrawable(2 + Math.floor(Math.random()*3), 2 + Math.floor(Math.random()*3), SOME_COLORS[layer])
		});
	}
	return g;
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
	const shadowCanvas = document.createElement("canvas");

	const shadowIntensity = 0.5;

	const scene = generateScene();
	const queue = new ARenderItemQueue();

	let previousRenderTime = 0;

	function render() {
		const renderStartTime = performance.now();

		const aspectRatio = canv.clientWidth / canv.clientHeight;
		const targetHeight = Math.min(canv.clientHeight, 768);
		const targetWidth = Math.floor(targetHeight * aspectRatio);

		if( canv.width != targetWidth || canv.height != targetHeight ) {
			canv.width = targetWidth;
			canv.height = targetHeight;
		
			layerCanvas.width = targetWidth;
			layerCanvas.height = targetHeight;
		
			shadowCanvas.width = targetWidth;
			shadowCanvas.height = targetHeight;
		}

		const layerCtx = layerCanvas.getContext('2d');
		const shadowCtx = shadowCanvas.getContext('2d');
		const mainCtx = canv.getContext('2d');

		queue.clear();
		scene.render({
			x: canv.width/2,
			y: canv.height/2,
			z: 0,
			scale: 24
		}, {
			offsetPerLayer: { x: 0.5, y: 0.25 },
			layers: [0, 1, 2, 3, 4],
		}, queue);
		const layers = queue.getLayerRenderLists();

		if( layerCtx && shadowCtx && mainCtx ) {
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
			mainCtx.fillText(`${targetWidth} x ${targetHeight}; last frame took ${previousRenderTime} ms`, 10, 20);
			previousRenderTime	
		}

		const renderEndTime = performance.now();
		previousRenderTime = renderEndTime - renderStartTime;
		console.log(`Rendering took ${previousRenderTime} ms`);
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
