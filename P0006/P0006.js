"use strict";

let canv = document.getElementById('the-canv');
let ctx = canv.getContext('2d');

// object model based on
// https://gitlab.com/TOGoS/Game21/-/blob/master/src/main/ts/togos-game21/world.ts

// TODO: Selected objects should probably be separated from the objects themselves,
//   similar to how the hovered object is.
// TODO: Probably reference objects by name instead of by pointer, for easier [de]serialization
// TODO: Connect output to input ports by clicking+dragging
// TODO: Use even more of Game21 object model; it was very well thought-out and I seem to
//   trend towards it.  No need to reinvent things that I already invented!

let objects = [
	{
		"classRef": "Rectangle",
		color: 'green',
		isSelected: false,
		position: { x: 100, y: 100 },
		bounds: { minX: -20, minY: -10, maxX: 20, maxY: 20 },
		components: [
			{
				classRef: "http://ns.nuke24.net/SynthGen2100/Component/Output",
				name: "out0",
				position: { x: -10, y: 20 }
			},
			{
				classRef: "http://ns.nuke24.net/SynthGen2100/Component/Output",
				name: "out1",
				position: { x: +10, y: 20 }
			},
		],
	},
	{
		"classRef": "Rectangle",
		color: 'red',
		isSelected: false,
		position: { x: 120, y: 100 },
		bounds: { minX: -20, minY: -10, maxX: 20, maxY: 20 },
		components: [
			{
				classRef: "http://ns.nuke24.net/SynthGen2100/Component/Output",
				name: "out0",
				position: { x: -10, y: 20 }
			},
			{
				classRef: "http://ns.nuke24.net/SynthGen2100/Component/Output",
				name: "out1",
				position: { x: +10, y: 20 }
			},
		],
	},
	{
		"classRef": "Rectangle",
		color: 'gray',
		isSelected: false,
		position: { x: 100, y: 140 },
		bounds: { minX: -20, minY: -10, maxX: 20, maxY: 20 },
	},
];

const POINT_BOUNDS = {minX: 0, minY: 0, maxX: 0, maxY: 0};
// Let's treat ports as points
const PORT_BOUNDS = {minX: -1, minY: -1, maxX: 1, maxY: 1};
const MIN_OUTLINE_SIZE = 10;
const MIN_HOVERBOX_SIZE = 10;

function pointWithinBounds( point, objectBounds, minTargetSize ) {
	//console.log("Checking if "+positionToString(point)+" is within "+boundsToString(objectBounds)+"...");
	let width = Math.max(minTargetSize, objectBounds.maxX - objectBounds.minX);
	let minX = (objectBounds.maxX + objectBounds.minX - width) / 2;
	if( point.x < minX ) {
		//console.log("No, because "+point.x+" < "+minX);
		return false;
	}
	let maxX = (objectBounds.maxX + objectBounds.minX + width) / 2;
	if( point.x > maxX ) {
		//console.log("No, because "+point.x+" < "+maxX);
		return false;
	}

	let height = Math.max(minTargetSize, objectBounds.maxY - objectBounds.minY);
	let minY = (objectBounds.maxY + objectBounds.minY - height) / 2;
	if( point.y < minY ) {
		//console.log("No, because "+point.y+" < "+minY);
		return false;
	}
	let maxY = (objectBounds.maxY + objectBounds.minY + height) / 2;
	if( point.y > maxY ) {
		//console.log("No, because "+point.y+" > "+maxY);
		return false;
	}
	
	//console.log("Yes!");
	return true;
}

function getObjectBounds( object ) {
	if( object.bounds != undefined ) return object.bounds;

	switch( object.classRef ) {
	case "http://ns.nuke24.net/SynthGen2100/Component/Output":
	case "http://ns.nuke24.net/SynthGen2100/Component/Input":
		return PORT_BOUNDS;
	}

	// Otherwise it can be implied by class.
	// But return zero for now.
	return POINT_BOUNDS;
}

function findHoveredObject( objects, cursorPosition ) {
	if( cursorPosition == undefined ) return undefined;
	
	let hoveredObject = undefined;
	// Objects later in the list and components take priority
	//console.log("Looking for hovered object at "+positionToString(cursorPosition));
	
	// Re-used 'local variables'
	let objRelativePos = {x:0, y:0};

	for( let o in objects ) {
		let obj = objects[o];
		if( obj.position == undefined ) {
			console.error(".position is undefined on", obj, "list provided", objects);
			return undefined;
		}
		objRelativePos.x = cursorPosition.x - obj.position.x;
		objRelativePos.y = cursorPosition.y - obj.position.y;
		let objBounds = getObjectBounds(obj);
		if( pointWithinBounds( objRelativePos, objBounds, MIN_HOVERBOX_SIZE ) ) {
			hoveredObject = obj;
		}
		if( obj.components != undefined ) {
			let h = findHoveredObject( obj.components, objRelativePos );
			if( h != undefined ) hoveredObject = h;
		}
	}
	return hoveredObject;
}

let hoveredObject = undefined; // Updated before draw calls

function outlineRect( ctx, strokeStyle, strokeWidth, x0, y0, w, h ) {
	let x1 = x0+w;
	let y1 = y0+h;
	
	// I like my outline rectangles to be centered,
	// so round symmetrically by subtracting on the
	// top/left and adding on the bottom/right:
	const ROUNDING_HINT = 0.001;

	let roundOff = (Math.round(strokeWidth) & 1 == 0) ? 0 : 0.5;
	x0 = Math.round(x0 + roundOff - ROUNDING_HINT) - roundOff;
	x1 = Math.round(x1 + roundOff + ROUNDING_HINT) - roundOff;
	y0 = Math.round(y0 + roundOff - ROUNDING_HINT) - roundOff;
	y1 = Math.round(y1 + roundOff + ROUNDING_HINT) - roundOff;
	
	ctx.strokeStyle = strokeStyle;
	ctx.lineWidth = strokeWidth;
	ctx.strokeRect(x0, y0, x1-x0, y1-y0);
}

function drawObject( object, ctx, position, scale ) {
	let objBounds = getObjectBounds(object);
	let rectX = position.x + objBounds.minX * scale;
	let rectY = position.y + objBounds.minY * scale;
	let rectW = (objBounds.maxX - objBounds.minX) * scale;
	let rectH = (objBounds.maxY - objBounds.minY) * scale;

	let outlineRectW = Math.max(MIN_OUTLINE_SIZE, rectW + 2);
	let outlineRectH = Math.max(MIN_OUTLINE_SIZE, rectH + 2);
	let outlineRectX = position.x + (objBounds.minX*scale + objBounds.maxX*scale - outlineRectW) / 2;
	let outlineRectY = position.y + (objBounds.minY*scale + objBounds.maxY*scale - outlineRectH) / 2;

	if( object.isSelected ) {
		outlineRect(ctx, 'white', 2, outlineRectX, outlineRectY, outlineRectW, outlineRectH);
	} else if( hoveredObject == object ) {
		outlineRect(ctx, 'lime', 1, outlineRectX, outlineRectY, outlineRectW, outlineRectH);
	}

	// TODO: Code to draw different object types
	ctx.fillStyle = object.color == undefined ? 'white' : object.color;
	ctx.fillRect(rectX, rectY, rectW, rectH);

	if( object.components ) {
		let childPosition = {x:0, y:0};
		for( let c in object.components ) {
			let component = object.components[c];
			childPosition.x = position.x + component.position.x * scale;
			childPosition.y = position.y + component.position.y * scale;
			drawObject(component, ctx, childPosition, scale);
		}
	}
}

function drawObjects( objects, ctx, position, scale ) {
	let pos = { x: position.x, y: position.y };
	for( let o in objects ) {
		let obj = objects[o];
		pos.x = position.x + obj.position.x * scale;
		pos.y = position.y + obj.position.y * scale;
		drawObject(obj, ctx, pos, scale);
	}
}

let zoomLevel = 1; // How many screen pixels per world unit?
let centeredPos = {x:0, y:0};

function canvasToWorldPosition(pos) {
	return { x: (pos.x - canv.width / 2) / zoomLevel + centeredPos.x, y: (pos.y - canv.height/2) / zoomLevel + centeredPos.y };
}

function redraw() {
	ctx.fillStyle = 'black';
	ctx.fillRect(0, 0, canv.width, canv.height);
	hoveredObject = findHoveredObject( objects, getMouseWorldPosition() );
	//console.log("Hovered object", hoveredObject);
	drawObjects( objects, ctx, {x:canv.width/2 - centeredPos.x * zoomLevel, y:canv.height/2 - centeredPos.y * zoomLevel}, zoomLevel );
	
	ctx.fillStyle = 'white';
	ctx.fillText("Cursor client position: "+positionToString(mouseClientPosition)+", world position: "+positionToString(getMouseWorldPosition())+" "+
					 "zoom level: "+zoomLevel, 4, canv.height-20);
}

function scheduleRedraw() {
	window.requestAnimationFrame(redraw);
}

function adjustBounds( bounds, offset ) {
	return {
		minX: bounds.minX + offset.x,
		maxX: bounds.maxX + offset.x,
		minY: bounds.minY + offset.y,
		maxY: bounds.maxY + offset.y,
	};
}

function positionToString( position ) {
	if( position == undefined ) return "undefined";
	return position.x.toFixed(2)+","+position.y.toFixed(2);
}
function boundsToString( bounds ) {
	return bounds.minX+","+bounds.minY+" to "+bounds.maxX+","+bounds.maxY;
}

function forEachObjectAt( position, objects, minSize, callback ) {
	let objRelativePos = {x:0, y:0};
	for( let o in objects ) {
		let obj = objects[o];
		objRelativePos.x = position.x - obj.position.x;
		objRelativePos.y = position.y - obj.position.y;
		let objBounds = getObjectBounds(obj);
		if( pointWithinBounds( objRelativePos, objBounds, minSize ) ) {
			callback(obj);
		}
	}
}

let mouseClientPosition = undefined;
let mouseDownWorldPos = undefined;
/** undefined or {object, offsetFromCursor} */
let mouseDownOnObject = undefined;
let mouseDownButton = 0; // 0,1,2 = main/aux/secondary (usually 'left/middle/right')

const MOUSEBTN_MAIN = 0;
const MOUSEBTN_AUX = 1;
const MOUSEBTN_SECOND = 2;

function getMouseWorldPosition() {
	if( mouseClientPosition == undefined ) return undefined;
	let canvRect = canv.getBoundingClientRect();
	let canvPos = { x: mouseClientPosition.x - canvRect.left, y: mouseClientPosition.y - canvRect.top };
	return canvasToWorldPosition(canvPos);
}

function distanceBetween( posA, posB ) {
	if( posA == undefined || posB == undefined ) {
		return NaN;
	}
	let dx = posA.x - posB.x;
	let dy = posA.y - posB.y;
	return Math.sqrt(dx*dx + dy*dy);
}

canv.addEventListener('mouseup', (evt) => {
	let pos = getMouseWorldPosition();
	//console.log("Mouse up at "+positionToString(pos));
	let dragDistance = distanceBetween(pos, mouseDownWorldPos);
	//console.log("Drag distance from "+positionToString(mouseDownWorldPos)+" to "+positionToString(pos)+": "+dragDistance);
	if( dragDistance < 1 ) {
		let needRedraw = false;
		forEachObjectAt( mouseDownWorldPos, objects, MIN_HOVERBOX_SIZE, (obj) => {
			obj.isSelected = !obj.isSelected;
			//console.log("Clicked object!  Selected = "+obj.isSelected);
			needRedraw = true;
		});
		if( needRedraw ) {
			scheduleRedraw();
		}
	}
	mouseDownWorldPos = undefined;
	mouseDownOnObject = undefined;
});

// Either mouse moved, or world moved under it.
function mousePotentiallyMoved() {
	// TODO: If multiple selected objects,
	// dragging should move all of them.
	if( mouseDownWorldPos != undefined ) {
		let pos = getMouseWorldPosition();
		//console.log("Mouse moving to "+positionToString(pos));
		if( mouseDownButton == MOUSEBTN_MAIN && mouseDownOnObject ) {
			// Drag object
			mouseDownOnObject.object.position = {
				x: pos.x + mouseDownOnObject.offsetFromCursor.x,
				y: pos.y + mouseDownOnObject.offsetFromCursor.y,
			};
			scheduleRedraw();
		} else if( mouseDownButton == MOUSEBTN_AUX ) {
			// Drag world
			let offset = {
				x: pos.x - mouseDownWorldPos.x,
				y: pos.y - mouseDownWorldPos.y,
			};
			centeredPos = {
				x: centeredPos.x - offset.x,
				y: centeredPos.y - offset.y,
			};
			scheduleRedraw();
		}
	}
	scheduleRedraw();
}

canv.addEventListener('mousemove', (evt) => {
	mouseClientPosition = {x: evt.clientX, y: evt.clientY};
	mousePotentiallyMoved();
});
canv.addEventListener('resize', (evt) => {
	console.log("Resize!");
	mousePotentiallyMoved();
});

canv.addEventListener('wheel', (evt) => {
	// Want the mouse position to correspond to the same point it did before
	let oldWorldPos = getMouseWorldPosition();
	zoomLevel *= Math.pow(2, -evt.deltaY / 100);
	let newWorldPos = getMouseWorldPosition();
	// Fix it lol
	centeredPos = {
		x: centeredPos.x + oldWorldPos.x - newWorldPos.x,
		y: centeredPos.y + oldWorldPos.y - newWorldPos.y,
	};
	scheduleRedraw();
	evt.preventDefault();
});

canv.addEventListener('mousedown', (evt) => {
	// Prevents the browser from interpreting middle-click as scrolling
	evt.preventDefault();

	mouseDownWorldPos = getMouseWorldPosition();
	mouseDownButton = evt.button;
	//console.log("mousedown at clientPos:"+evt.clientX+","+evt.clientY+" worldPos:"+positionToString(mouseDownWorldPos)+" button:"+evt.button);
	mouseDownOnObject = undefined;
	forEachObjectAt( mouseDownWorldPos, objects, MIN_HOVERBOX_SIZE, (obj) => {
		mouseDownOnObject = {
			object: obj,
			offsetFromCursor: { x: obj.position.x - mouseDownWorldPos.x, y: obj.position.y - mouseDownWorldPos.y },
		};
	});
});

canv.addEventListener('contextmenu', (evt) => {
	evt.preventDefault();
});

scheduleRedraw();
