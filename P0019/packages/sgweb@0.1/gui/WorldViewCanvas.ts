/// <reference no-default-lib="true"/>
/// <reference lib="dom"/>
/// <reference lib="es2021"/>

import { SimpleVariable } from 'SGP0019PACKAGES/tdobservable@0.1/variables.ts';

const UNIT_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/unit");

type CanvasPixel = number & { [UNIT_SYMBOL]?: "canvas-pixel" };
type ClientPixel = number & { [UNIT_SYMBOL]?: "client-pixel" };
type WorldUnit   = number & { [UNIT_SYMBOL]?: "world-unit" };

interface Vector2D<T> {
	x: T;
	y: T;
}
interface Vector3D<T> {
	x: T;
	y: T;
	z: T;
}

interface ViewDragEvent {
	status: "grab"|"move"|"release";
	clientX: ClientPixel;
	clientY: ClientPixel;
}

interface WorldViewPosition {
	focusPixel : Vector2D<CanvasPixel>;
	focusPosition : Vector2D<WorldUnit>;
	zoomPower : number;
}

function addDragTracker(element:HTMLElement, button:number, listener:(ds:ViewDragEvent)=>void ) {
	const mouseMoveListener = (event:MouseEvent) => {
		listener({
			status: "move",
			clientX: event.clientX,
			clientY: event.clientY,
		});
	}
	const mouseUpListener = (event:MouseEvent) => {
		removeListeners();
		listener({
			status: "release",
			clientX: event.clientX,
			clientY: event.clientY,
		});
	}

	function addListeners() {
		addEventListener("mousemove", mouseMoveListener);
		addEventListener("mouseup", mouseUpListener);
	}
	function removeListeners() {
		removeEventListener("mousemove", mouseMoveListener);
		removeEventListener("mouseup", mouseUpListener);
	}

	element.addEventListener("mousedown", (event:MouseEvent) => {
		if( event.button != button ) return;
		
		addListeners();

		listener({
			status: "grab",
			clientX: event.clientX,
			clientY: event.clientY,
		});
	})
}

export interface PaintArg {
	locationId : string;
	/** World position corresponding to the 0, 0 pixel */
	topLeftPosition: Vector2D<WorldUnit>;
	scale: number;
	canvas: HTMLCanvasElement;
}
type WorldPaintFunction<T> = (this:T, paintArg:PaintArg) => void

type InputHandlerName =
	"middle-drag-to-pan"|
	"scroll-wheel-to-zoom"|
	"arrows-to-pan";

function constVec<T>(x:T, y:T, z:T) : Readonly<Vector3D<T>> {
	return Object.freeze({x,y,z});
}

const VEC_NAN        = constVec(NaN,NaN,NaN);
const VEC_ZERO       = constVec( 0, 0, 0);
const VEC_POSITIVE_X = constVec(+1, 0, 0);
const VEC_POSITIVE_Y = constVec( 0,+1, 0);
const VEC_NEGATIVE_X = constVec(-1, 0, 0);
const VEC_NEGATIVE_Y = constVec( 0,-1, 0);

interface WorldViewCamera {
	locationId : string; // like a 'room ID'
	focusPixel : Vector2D<CanvasPixel>;
	focusPosition : Vector2D<WorldUnit>; // position relative to location
	zoomPower : number;
}

function getScale(cam:WorldViewCamera) : number {
	return 2 ** cam.zoomPower;
}

interface CanvasSizey {
	clientLeft : number;
	clientTop : number;
	clientWidth : number;
	clientHeight : number;
	width : number;
	height : number;
}

/**
 * Note that this function will correctly handle the case where
 * pos and into are be the same vector, e.g. VEC_SCRATCH;
 * 
 * @param {Vector2D<number>} pos position in 'client' space (i.e. {x: evt.clientX, y: evt.clientY})
 * @param {HTMLCanvasElement} canv the canvas element into whose pixel coordinate space we translate to turn the input position
 * @param {Vector2D<number>} into the object into which to store the result, which defaults to a new one
 * @returns
 */
function getPixelPositionOfClientPosition(pos:Vector2D<ClientPixel>, canv:CanvasSizey, into:Vector2D<number>={x:0, y:0}) : Vector2D<CanvasPixel> {
	into.x = (pos.x - canv.clientLeft) * canv.width / canv.clientWidth;
	into.y = (pos.y - canv.clientTop) * canv.height / canv.clientHeight;
	return into;
}


function getWorldPositionAtPixelPosition(ppos:Vector2D<CanvasPixel>, cam:WorldViewCamera) : Vector2D<number> {
	const focPos = cam.focusPosition;
	const focPix = cam.focusPixel;
	const scale = getScale(cam);
	return {
		x: focPos.x + (ppos.x - focPix.x) / scale,
		y: focPos.y + (ppos.y - focPix.y) / scale,
	}
}

/**
 * A vector object intended to be re-used as scratch space
 * to avoid unnecessary allocations of new objects
 */
const VEC_SCRATCH : Vector3D<number> = {x:0, y:0, z:0};

export class WorldViewCanvasManager
{
	#canvas : HTMLCanvasElement;
	//#focusPixel : Vector2D<CanvasPixel> = {x: 0, y: 0};
	//#focusPosition : Vector2D<WorldUnit> = {x: 0, y: 0};
	//#zoomPower = 0;

	readonly cameraVariable = new SimpleVariable<Readonly<WorldViewCamera>>({
		locationId: "",
		focusPixel: {x: 0, y: 0},
		focusPosition: {x: 0, y: 0},
		zoomPower: 0,
	});

	lookAt(locationId:string, position:Vector2D<WorldUnit>, scale?:number) {
		const newCam : WorldViewCamera = {
			...this.cameraVariable.value,
			locationId,
			focusPosition: position,
		}
		if( scale ) newCam.zoomPower = Math.log2(scale);
		this.cameraVariable.update(newCam);
	}

	#viewDragOrigin : Vector2D<WorldUnit>|undefined;
	
	#repaintRequested = false;
	
	#paintArg : PaintArg;

	get scale() {
		return 2 ** this.cameraVariable.value.zoomPower;
	}
	set scale(s:number) {
		this.cameraVariable.update({
			...this.cameraVariable.value,
			zoomPower: Math.log2(s)
		});
	}
	get canvas() {
		return this.#canvas;
	}
	
	/**
	 * User-provided function to be run before each paint, during rendering of the animation frame,
	 * which may adjust canvas size, positioning, or other variables
	 * that influence painting.
	 * 
	 * May also be called at any other point.
	 * 
	 * This may call requestRepaint() from within prepaint.
	 * If called right before paint(), it will not trigger an additional re-paint.
	 * 
	 * @this {WorldViewCanvas}
	 */
	public prepaint : (this:this) => void = () => {}
	/**
	 * User-provided function to do the rendering.
	 * This should not adjust canvas siz or any other properties.
	 * 
	 * @this {WorldViewCanvas}
	 * @param {PaintArg} paintArg
	 */
	public paint : WorldPaintFunction<this> = () => {}

	public readonly cursorWorldPositionVariable = new SimpleVariable<Vector2D<WorldUnit>>(VEC_NAN);
	public readonly cursorClientPositionVariable = new SimpleVariable<Vector2D<ClientPixel>>(VEC_NAN);

	#repaint = (() => {
		this.prepaint();
		// Changes made in prepaint should not trigger an additional paint,
		// since we're already about to do it!
		this.#repaintRequested = false;
		const cam = this.cameraVariable.value;
		const scale = 2 ** cam.zoomPower;
		this.#paintArg.locationId = cam.locationId;
		this.#paintArg.topLeftPosition.x = cam.focusPosition.x - (cam.focusPixel.x / scale);
		this.#paintArg.topLeftPosition.y = cam.focusPosition.y - (cam.focusPixel.y / scale);
		this.#paintArg.scale = scale;
		this.paint(this.#paintArg);
	}).bind(this);
	
	/**
	 * Request that the canvas be repainted at the next opportunity.
	 * Multiple successive calls will trigger only a single repaint,
	 * so it is safe to requestRepaint after any change that might influence
	 * what is to be rendered.
	 */
	public requestRepaint() {
		if( !this.#repaintRequested ) {
			requestAnimationFrame(this.#repaint);
			this.#repaintRequested = true;
		}
	}
	
	#getPixelPositionOfMouseEvent(evt:{clientX: ClientPixel, clientY: ClientPixel}, into:Vector2D<number>={x:0,y:0}) : Vector2D<CanvasPixel> {
		VEC_SCRATCH.x = evt.clientX;
		VEC_SCRATCH.y = evt.clientY;
		return getPixelPositionOfClientPosition(VEC_SCRATCH, this.canvas, into);
	}
	#getWorldPositionOfClientPosition(pos:Vector2D<ClientPixel>) : Vector2D<WorldUnit> {
		return getWorldPositionAtPixelPosition(getPixelPositionOfClientPosition(pos, this.#canvas), this.cameraVariable.value);
	}
	
	public getWorldPositionOfMouseEvent(evt:{clientX: number, clientY: number}) : Vector2D<WorldUnit> {
		return getWorldPositionAtPixelPosition(this.#getPixelPositionOfMouseEvent(evt, VEC_SCRATCH), this.cameraVariable.value);
	}

	#setViewPosition(x:WorldUnit, y:WorldUnit, zoomPower:number) {
		if( !isFinite(x) || !isFinite(y) ) {
			throw new Error(`WorldViewCanvasManager: someone tried to set focus pixel to non-finite position (${x}, ${y})`);
		}
		const cam = this.cameraVariable.value;
		if( x != cam.focusPosition.x || y != cam.focusPosition.y ) {
			this.cameraVariable.update({
				...cam,
				focusPosition: { x, y },
				zoomPower,
			});
		} else if( zoomPower != cam.zoomPower ) {
			this.cameraVariable.update({
				...cam,
				zoomPower,
			});
		}
	}
	
	public setCanvasSize(w:CanvasPixel, h:CanvasPixel) {
		if( this.canvas.width != w || this.canvas.height != h ) {
			this.canvas.width  = w;
			this.canvas.height = h;
			this.requestRepaint();
		}
	}
	
	public setFocuxPixel(x:CanvasPixel, y:CanvasPixel) {
		if( !isFinite(x) || !isFinite(y) ) {
			throw new Error(`WorldViewCanvasManager: someone tried to set focus pixel to non-finite position (${x}, ${y})`);
		}
		const cam = this.cameraVariable.value;
		if( cam.focusPixel.x != x || cam.focusPixel.y != y ) {
			cam.focusPixel.x = x;
			cam.focusPixel.y = y;
			this.#updateCursorPosition();
			this.requestRepaint();
		}
	}

	get cursorPixelPosition() : Vector2D<CanvasPixel> {
		return getPixelPositionOfClientPosition(this.cursorClientPositionVariable.value, this.#canvas);
	}

	#updateCursorPosition() {
		this.cursorWorldPositionVariable.update(this.#getWorldPositionOfClientPosition(this.cursorClientPositionVariable.value));
	}
	
	protected handleViewDrag(event:ViewDragEvent) {
		if( event.status == "grab" ) {
			this.#viewDragOrigin = this.getWorldPositionOfMouseEvent(event);
		} else {
			const dragOrigin = this.#viewDragOrigin;
			if( dragOrigin == undefined ) return;
			
			const canv = this.#canvas;
			const cam = this.cameraVariable.value;
			const focusPixel = cam.focusPixel;
			const currentScale = this.scale;
			// Set such that the drag origin is now at the given screen location
			// Offset of the grabbed position from the reference pixel:
			const offsetX = ((event.clientX - canv.clientLeft) * canv.width  / canv.clientWidth  - focusPixel.x) / currentScale;
			const offsetY = ((event.clientY - canv.clientTop ) * canv.height / canv.clientHeight - focusPixel.y) / currentScale;
			this.#setViewPosition(
				dragOrigin.x - offsetX,
				dragOrigin.y - offsetY,
				cam.zoomPower
			);
			if( event.status == "release" ) {
				this.#viewDragOrigin = undefined;
			}
		}
	}

	protected handleWheelEvent(evt:WheelEvent) {
		const cam = this.cameraVariable.value;
		const cursorPixelPos = this.#getPixelPositionOfMouseEvent(evt);
		const cursorWorldPos = getWorldPositionAtPixelPosition(cursorPixelPos, cam);
		const refPixPos = cam.focusPixel;
		const newZoom = cam.zoomPower - evt.deltaY / 128;
		const newScale = 2 ** newZoom;
		this.#setViewPosition(
			cursorWorldPos.x - (cursorPixelPos.x - refPixPos.x) / newScale,
			cursorWorldPos.y - (cursorPixelPos.y - refPixPos.y) / newScale,
			newZoom
		);
		evt.stopImmediatePropagation();
	}

	
	protected handleKeyDown(evt:KeyboardEvent) {
		let direction = VEC_ZERO;
		switch( evt.code ) {
		case "ArrowLeft" : direction = VEC_NEGATIVE_X; break;
		case "ArrowRight": direction = VEC_POSITIVE_X; break;
		case "ArrowUp"   : direction = VEC_NEGATIVE_Y; break;
		case "ArrowDown" : direction = VEC_POSITIVE_Y; break;
		}
		if( direction == VEC_ZERO ) return;

		const cam = this.cameraVariable.value;
		const scale = getScale(cam);
		const viewWidth = this.#canvas.width / scale;
		const viewHeight = this.#canvas.height / scale;
		this.#setViewPosition(
			cam.focusPosition.x + direction.x * viewWidth / 4,
			cam.focusPosition.y + direction.y * viewHeight / 4,
			cam.zoomPower,
		);
		evt.preventDefault();
		evt.stopPropagation();
	}
	
	protected initializeMiddleDragToPan() {
		addDragTracker(this.#canvas, 1, this.handleViewDrag.bind(this));
	}

	protected initializeScrollWheelToZoom() {
		this.#canvas.addEventListener("wheel", this.handleWheelEvent.bind(this));
	}

	protected initializeArrowsKeysToPan() {
		console.log("I AM registering key event listeners!");
		globalThis.addEventListener("keydown", this.handleKeyDown.bind(this));
	}

	public initializeInputHandlers(whichOnes:(InputHandlerName|"*")[]=["*"]) {
		console.log(`WorldViewCanvasManager#initializeInputHandlers(${JSON.stringify(whichOnes)}`);
		this.#canvas.addEventListener("click", () => {
			this.#canvas.focus();
		});
		this.#canvas.addEventListener("mousemove", (evt:MouseEvent) => {
			this.cursorClientPositionVariable.update({x:evt.clientX, y:evt.clientY});
		});
		this.#canvas.addEventListener("mouseleave", (_evt:MouseEvent) => {
			this.cursorWorldPositionVariable.update(VEC_NAN);
		});
		for( const handler of whichOnes ) {
			switch( handler ) {
			case "arrows-to-pan":
				this.initializeArrowsKeysToPan();
				break;
			case "middle-drag-to-pan":
				this.initializeMiddleDragToPan();
				break;
			case "scroll-wheel-to-zoom":
				this.initializeScrollWheelToZoom();
				break;
			case "*":
				this.initializeMiddleDragToPan();
				this.initializeScrollWheelToZoom();
				this.initializeArrowsKeysToPan();
				break;
			}
		}
	}

	constructor(canvas:HTMLCanvasElement) {
		this.#canvas = canvas;
		this.#paintArg = {
			locationId: "",
			topLeftPosition: {x: 0, y: 0},
			scale: 0,
			canvas: canvas,
		}
		this.cursorClientPositionVariable.addEventListener("change", this.#updateCursorPosition.bind(this));
		this.cameraVariable.addEventListener("change", () => {
			this.#updateCursorPosition();
			this.requestRepaint();
		})
	}
}

interface RectangleSize<T> {
	width: T;
	height: T;
}

interface DemoThing {
	color: string;
	position: Vector2D<WorldUnit>;
	size: RectangleSize<WorldUnit>;
}
const demoThings : DemoThing[] = [];
for( let i=0; i<1000; ++i ) {
	const size = 16 + Math.floor(Math.random() * 16);
	demoThings.push({
		color: '#797',
		position: {
			x: (Math.random() - 0.5) * 1000 * (1 + Math.random() * 2),
			y: (Math.random() - 0.5) * 1000 * (1 + Math.random() * 2),
		},
		size: {
			width: size,
			height: size,
		}
	})
}
export function demoPaint(paintArg:PaintArg) {
	const canvas = paintArg.canvas;
	const ctx = canvas.getContext('2d');
	if( ctx == undefined ) return;

	ctx.fillStyle = '#000';
	ctx.fillRect(0, 0, canvas.width, canvas.height);
	ctx.fillStyle = '#797';
	for( const item of demoThings ) {
		ctx.fillStyle = item.color;
		const minX = Math.round( ((item.position.x - item.size.width/2) - paintArg.topLeftPosition.x) * paintArg.scale );
		const minY = Math.round( ((item.position.y - item.size.height/2) - paintArg.topLeftPosition.y) * paintArg.scale );
		const maxX = Math.round( minX + item.size.width  * paintArg.scale );
		const maxY = Math.round( minY + item.size.height * paintArg.scale );
		ctx.fillRect(minX, minY, maxX - minX, maxY - minY );
	}
}
demoPaint.world = {
	things: demoThings,
	getThingAt(pos:Vector2D<WorldUnit>) : DemoThing|undefined {
		let minDistSquared = Infinity;
		let closestThing = undefined;
		for( const thing of this.things ) {
			const dx = thing.position.x - pos.x;
			const dy = thing.position.y - pos.y;
			const distSquared = (dx*dx + dy*dy);
			if( distSquared < minDistSquared ) {
				closestThing = thing;
				minDistSquared = distSquared;
			}
		}
		return closestThing;
	}
};
