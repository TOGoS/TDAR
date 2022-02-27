/// <reference no-default-lib="true"/>
/// <reference lib="es2021"/>
/// <reference lib="dom"/>

/**
 * Q: Please describe the algorithm you wish to demonstrate
 * 
 * In order to draw a bunch of objects with shadows,
 * where objects may exist on multiple planes and therefore
 * must be able to have shadows at different distances
 * 
 * Objects are rendered in two passes:
 * - Any object that is suspected to contribute to the resulting image
 *   is asked to draw itself by adding primitives to a list.
 *   Each primitive has an associated layer.
 *   Even layers are surfaces, odd are shadows, let's say.
 *   0 being a surface, and 1 being the shadows to be drawn on that surface.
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

	const aspectRatio = canv.clientWidth / canv.clientHeight;
	canv.height = 768;
	canv.width = canv.height * aspectRatio;

	const layerCanvas = document.createElement("canvas");
	layerCanvas.width = canv.width;
	layerCanvas.height = canv.height;

	const shadowCanvas = document.createElement("canvas");
	shadowCanvas.width = canv.width;
	shadowCanvas.height = canv.height;

	const renderStartTime = performance.now();
	const layerCtx = layerCanvas.getContext('2d');
	const shadowCtx = shadowCanvas.getContext('2d');
	const mainCtx = canv.getContext('2d');
	if( layerCtx && shadowCtx && mainCtx ) {
		// Draw surface
		layerCtx.fillStyle = 'orange';
		layerCtx.fillRect(24,24,72,24);

		// Draw shadows
		//shadowCtx.fillStyle = 'white';
		shadowCtx.clearRect(0,0,shadowCanvas.width,shadowCanvas.height);
		shadowCtx.fillStyle = 'black';
		shadowCtx.globalCompositeOperation = 'darken';
		shadowCtx.fillRect(16,16, 24,24);
		shadowCtx.fillRect(64,16, 24,24);

		layerCtx.globalCompositeOperation = 'source-atop';
		layerCtx.globalAlpha = 0.5;
		layerCtx.drawImage(shadowCanvas, 0, 0);

		mainCtx.drawImage(layerCanvas, 0, 0);
		const renderEndTime = performance.now();
		console.log(`Rendering took ${renderEndTime - renderStartTime} ms`);
	}
}
