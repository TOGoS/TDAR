let canv = document.getElementById('the-canv');
let ctx = canv.getContext('2d');

// object model based on
// https://gitlab.com/TOGoS/Game21/-/blob/master/src/main/ts/togos-game21/world.ts

let objects = [
	{
		"classRef": "Rectangle",
		color: 'green',
		isSelected: false,
		position: { x: 100, y: 100 },
		bounds: { minX: -20, minY: -10, maxX: 20, maxY: 20 },
	},
	{
		"classRef": "Rectangle",
		color: 'red',
		isSelected: false,
		position: { x: 120, y: 100 },
		bounds: { minX: -20, minY: -10, maxX: 20, maxY: 20 },
	},
	{
		"classRef": "Rectangle",
		color: 'gray',
		isSelected: false,
		position: { x: 100, y: 140 },
		bounds: { minX: -20, minY: -10, maxX: 20, maxY: 20 },
	},
];

function drawObject( object, ctx, position, scale ) {
	let rectX = position.x + object.bounds.minX * scale;
	let rectY = position.y + object.bounds.minY * scale;
	let rectW = (object.bounds.maxX - object.bounds.minX) * scale;
	let rectH = (object.bounds.maxY - object.bounds.minY) * scale;

	ctx.fillStyle = object.color;
	ctx.fillRect(rectX, rectY, rectW, rectH);
	if( object.isSelected ) {
		ctx.strokeStyle = 'white';
		ctx.lineWidth = 2;
		ctx.strokeRect(rectX, rectY, rectW, rectH);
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

let centeredPos = {x:0, y:0};

function canvasToWorldPosition(pos) {
	return { x: pos.x - canv.width / 2 + centeredPos.x, y: pos.y - canv.height/2 + centeredPos.y };
}

function redraw() {
	ctx.fillStyle = 'black';
	ctx.fillRect(0, 0, canv.width, canv.height);
	drawObjects( objects, ctx, {x:canv.width/2 - centeredPos.x, y:canv.height/2 - centeredPos.y}, 1 );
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
	return position.x+","+position.y;
}
function boundsToString( bounds ) {
	return bounds.minX+","+bounds.minY+" to "+bounds.maxX+","+bounds.maxY;
}

function forEachObjectAt( position, objects, callback ) {
	for( let o in objects ) {
		let obj = objects[o];
		//console.log("Checking object at "+boundsToString(adjustBounds(obj.bounds, position))+" at position "+positionToString(position));
		if( position.x < obj.position.x + obj.bounds.minX ) continue;
		if( position.x > obj.position.x + obj.bounds.maxX ) continue;
		if( position.y < obj.position.y + obj.bounds.minY ) continue;
		if( position.y > obj.position.y + obj.bounds.maxY ) continue;
		callback(obj);
	}
}

let mouseDownWorldPos = undefined;
/** undefined or {object, offsetFromCursor} */
let mouseDownOnObject = undefined;
let mouseDownButton = 0; // 0,1,2 = main/aux/secondary (usually 'left/middle/right')

const MOUSEBTN_MAIN = 0;
const MOUSEBTN_AUX = 1;
const MOUSEBTN_SECOND = 2;

function getMouseEventWorldPosition(evt) {
	let canvRect = canv.getBoundingClientRect();
	let canvPos = { x: evt.clientX - canvRect.left, y: evt.clientY - canvRect.top };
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
	let pos = getMouseEventWorldPosition(evt);
	//console.log("Mouse up at "+positionToString(pos));
	let dragDistance = distanceBetween(pos, mouseDownWorldPos);
	//console.log("Drag distance from "+positionToString(mouseDownWorldPos)+" to "+positionToString(pos)+": "+dragDistance);
	if( dragDistance < 1 ) {
		let needRedraw = false;
		forEachObjectAt( mouseDownWorldPos, objects, (obj) => {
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

// TODO: If multiple selected objects,
// dragging should move all of them.
canv.addEventListener('mousemove', (evt) => {
	if( mouseDownWorldPos != undefined ) {
		let pos = getMouseEventWorldPosition(evt);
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
});

canv.addEventListener('mousedown', (evt) => {
	// Prevents the browser from interpreting middle-click as scrolling
	evt.preventDefault();

	mouseDownWorldPos = getMouseEventWorldPosition(evt);
	mouseDownButton = evt.button;
	//console.log("mousedown at clientPos:"+evt.clientX+","+evt.clientY+" worldPos:"+positionToString(mouseDownWorldPos)+" button:"+evt.button);
	mouseDownOnObject = undefined;
	forEachObjectAt( mouseDownWorldPos, objects, (obj) => {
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
