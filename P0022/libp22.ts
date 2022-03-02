/// <reference no-default-lib="true"/>
/// <reference lib="dom"/>
/// <reference lib="es2021"/>
/// <reference path="./mqttws31.d.ts"/>

import { Variable, SettableVariable, UpdatableVariable } from './Variable.ts';
import { ValueWidget, SimpleValueNode } from './value-widgets.ts';
import { Commit, StateCommit, UpdateCommit } from './Commit.ts';

export const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");

//// Commit stuff

//import { HashAlgorithm, SHA1_ALGORITHM, BITPRINT_ALGORITHM } from 'SGP0019PACKAGES/tdccu@0.1/hash.ts';

interface SpanValue {
	className: string,
	text: string,
}

class SpanWidget implements ValueWidget<SpanValue> {
	constructor(protected spanElement:HTMLElement|undefined|null) {}
	set value(v:SpanValue) {
		if( this.spanElement == undefined ) return;
		this.spanElement.className = v.className;
		if( this.spanElement.firstChild ) {
			this.spanElement.firstChild.nodeValue = v.text;
		}
	}
}

interface ViewPosition {
	x: number;
	y: number;
	scale: number; // Size of a world object, in pixels
}

interface Vector2D<T> {
	x: T;
	y: T;
}

interface ViewDragEvent {
	status: "grab"|"move"|"release";
	clientX: number;
	clientY: number;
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

interface ChatMessage {
	classRef: "http://ns.nuke24.net/SynthGen2100/P0022/ChatMessage";
	fromName?: string;
	fromClientId: string;
	timestamp: number;
	text: string;
}

interface Particle {
	color: string;
	position: Vector2D<number>;
	diameter: number;
}

interface WorldState {
	particles: Particle[];
}

interface WorldUpdate {
	newChatMessages?: ChatMessage[],
}

import { BITPRINT_ALGORITHM as SOME_HASH_ALGO } from 'SGP0019PACKAGES/tdccu@0.1/hash.ts';

type HashedObjectID = string; // And is a URI of the form "urn:....#"
type P22CommitID = string & {
	[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/SynthGen2100/P0022/CommitID";
};
type P22WorldCommit = Commit<WorldState, WorldUpdate, P22CommitID>;
type P22WorldStateCommit = StateCommit<WorldState, WorldUpdate, P22CommitID>;

type ObjectInfo<T, ID> = {
	id: ID;
	serializedValue: Uint8Array,
	value: T;
};

function identifyBlob(data:Uint8Array) : string {
	const hasher = SOME_HASH_ALGO.createHasher();
	hasher.update(new TextEncoder().encode(JSON.stringify(data)));
	return SOME_HASH_ALGO.getUrn(new Uint8Array(hasher.digest()));
}
function identifyObjectEncodedBy(data:Uint8Array) : string {
	return identifyBlob(data) + "#";
}

type P22WSCI = ObjectInfo<P22WorldStateCommit, HashedObjectID>;

function newObjectInfo<C>(newObject:C) : ObjectInfo<C, HashedObjectID> {
	const serializedValue = new TextEncoder().encode(JSON.stringify(newObject));
	const newCommitId = identifyObjectEncodedBy(serializedValue);
	return {
		id: newCommitId,
		serializedValue: serializedValue,
		value: newObject,
	};
}

function mergeChatMessageLists(a:ChatMessage[], b:ChatMessage[]) : ChatMessage[] {
	if( a.length == 0 ) return b;
	if( b.length == 0 ) return a;
	let prevChatMessage : ChatMessage|undefined;
	return a.concat(b).sort((a,b) => {
		return (
			a.timestamp < b.timestamp ? -1 : a.timestamp > b.timestamp ? 1 :
			a.fromClientId < b.fromClientId ? -1 : a.fromClientId > b.fromClientId ? 1 :
			0
		);
	}).filter( cm => {
		if( prevChatMessage && cm.timestamp == prevChatMessage.timestamp && cm.fromClientId == prevChatMessage.fromClientId ) {
			return false;
		}
		prevChatMessage = cm;
		return true;
	});
}

/*
 * So uh, if there's multiple channels that each need
 * a state and an event sub-channel, there should be a convention for that.
 *
 * ${channelPrefix}/state : C<S>
 * ${channelPrefix}/update : C<U>
 * 
 * Rooms have multiple sub-channels, then...
 * 
 * ${roomPrefix}/chat/{state|update}
 * ${roomPrefix}/world/{state|update}
 * 
 * Each of those state+update channel groupings can then have an associated
 * Updater that manages the incoming and outgoing updates.
 * This could actually be a stack of updaters, one of which cares about commits
 * (C<S>, C<U>) and one built on top which abstracts away the commits to
 * work in terms of state and update objects (S, U)
 */

interface ViewState {
	// chat messages, world state, etc.
	// they don't all need to be in the CRDT
	chatMessages: ChatMessage[];
	worldState: WorldState;
	position: ViewPosition;
}

class P0022ViewStateVariable extends SimpleValueNode<ViewState> {
	constructor(
		initialState : ViewState,
		protected worldStateUpdater : Variable<WorldState>,
		protected chatMessagesUpdater : Variable<ChatMessage[]>,
	) {
		super(initialState);
		worldStateUpdater.addEventListener?.("change", () => {
			this.update({
				...this.value,
				worldState: worldStateUpdater.value,
			});
		});
		chatMessagesUpdater.addEventListener?.("change", () => {
			this.update({
				...this.value,
				chatMessages: chatMessagesUpdater.value,
			});
		});
	}
}

function worldToPixelPosition(pos:Vector2D<number>, refWorldPos:ViewPosition, refPixPos:Vector2D<number>) {
	return {
		x: (pos.x - refWorldPos.x) * refWorldPos.scale + refPixPos.x,
		y: (pos.y - refWorldPos.y) * refWorldPos.scale + refPixPos.y,
	};
}

function pixelToWorldPosition(ppos:Vector2D<number>, refWorldPos:ViewPosition, refPixPos:Vector2D<number>) : Vector2D<number> {
	return {
		x: refWorldPos.x + (ppos.x - refPixPos.x) / refWorldPos.scale,
		y: refWorldPos.y + (ppos.y - refPixPos.y) / refWorldPos.scale,
	}
}

function getPixelPositionOfMouseEvent(evt:{clientX: number, clientY: number}, canv:HTMLCanvasElement) : Vector2D<number> {
	return {
		x: (evt.clientX - canv.clientLeft) * canv.width / canv.clientWidth,
		y: (evt.clientY - canv.clientTop) * canv.height / canv.clientHeight,
	}
}



class P0022GUI {
	#viewStateVar : UpdatableVariable<ViewState>;
	#worldViewCanvas : HTMLCanvasElement;
	#cursorPositionVar = new SimpleValueNode<{clientX:number, clientY:number}>({clientX: 0, clientY: 0});
	#cursorPositionWidget : SettableVariable<SpanValue>;
	#worldRedrawRequested = false;
	/** Whatever pixel corresponds to the view position; usually center, but doesn't have to be */
	#refPixPos : Vector2D<number> = {x:0, y:0};
	constructor(
		opts: {
			viewStateVar: UpdatableVariable<ViewState>,
			worldViewCanvas: HTMLCanvasElement,
			cursorPositionWidget: SettableVariable<SpanValue>,
		}
	) {
		this.#viewStateVar = opts.viewStateVar;
		this.#worldViewCanvas = opts.worldViewCanvas;
		this.#cursorPositionWidget = opts.cursorPositionWidget;
		this.#viewStateVar.addEventListener?.("change", (_evt) => {
			this.#requestWorldRedraw();
			this.#updateCursorPosition();
		});

		const viewDragOriginVar = new SimpleValueNode<Vector2D<number>|undefined>(undefined);
	
		this.#worldViewCanvas.addEventListener("mousemove", (evt:MouseEvent) => {
			this.#cursorPositionVar.update({clientX: evt.clientX, clientY: evt.clientY});
		});
	
		this.#worldViewCanvas.addEventListener("wheel", (evt:WheelEvent) => {
			const pos = this.#viewStateVar.value.position;
			const cursorPixelPos = getPixelPositionOfMouseEvent(evt, this.#worldViewCanvas);
			const cursorWorldPos = this.#getWorldPositionAtPixelPosition(cursorPixelPos);
			const refPixPos = this.#refPixPos;
			const newScale = pos.scale * (2 ** (-evt.deltaY / 128));
			this.#setViewPosition({
				x: cursorWorldPos.x - (cursorPixelPos.x - refPixPos.x) / newScale,
				y: cursorWorldPos.y - (cursorPixelPos.y - refPixPos.y) / newScale,
				scale: newScale
			});
			evt.stopImmediatePropagation();
		});
	
		addDragTracker(this.#worldViewCanvas, 1, (event:ViewDragEvent) => {
			if( event.status == "grab" ) {
				viewDragOriginVar.update(this.#getWorldPositionOfMouseEvent(event));
			} else {
				const worldViewCanvas = this.#worldViewCanvas;
				const refPixPos = this.#refPixPos;
				const dragOrigin = viewDragOriginVar.value;
				const currentScale = this.#viewStateVar.value.position.scale;
				if( dragOrigin == undefined ) return;
				// Set such that the drag origin is now at the given screen location
				// Offset of the grabbed position from the reference pixel:
				const offset = {
					x: ((event.clientX - worldViewCanvas.clientLeft) * worldViewCanvas.width  / worldViewCanvas.clientWidth  - refPixPos.x) / currentScale,
					y: ((event.clientY - worldViewCanvas.clientTop ) * worldViewCanvas.height / worldViewCanvas.clientHeight - refPixPos.y) / currentScale,
				}
				this.#setViewPosition({
					x: dragOrigin.x - offset.x,
					y: dragOrigin.y - offset.y,
					scale: currentScale,
				})
				if( event.status == "release" ) {
					viewDragOriginVar.update(undefined);
				}
			}
		});
	}
	#setViewPosition(position:ViewPosition) {
		this.#viewStateVar.update({
			...this.#viewStateVar.value,
			position
		})
	}
	#getWorldPositionOfMouseEvent(evt:{clientX: number, clientY: number}) : Vector2D<number> {
		return this.#getWorldPositionAtPixelPosition(getPixelPositionOfMouseEvent(evt, this.#worldViewCanvas));
	}
	#getWorldPositionAtPixelPosition(ppos:Vector2D<number>) : Vector2D<number> {
		const viewState = this.#viewStateVar.value;
		const origin = viewState.position;
		return {
			x: origin.x + (ppos.x - this.#refPixPos.x) / origin.scale,
			y: origin.y + (ppos.y - this.#refPixPos.y) / origin.scale,
		}
	}
	#updateCursorPosition() {
		const cursorWorldPos = this.#getWorldPositionOfMouseEvent(this.#cursorPositionVar.value);
		this.#cursorPositionWidget.value = {
			className: "",
			text: `${cursorWorldPos.x.toFixed(2)}, ${cursorWorldPos.y.toFixed(2)}`,
		}
	}
	#requestWorldRedraw() {
		if( this.#worldRedrawRequested ) return;
			
		requestAnimationFrame(() => {
			this.#worldRedrawRequested = false;

			this.draw();
		});
		this.#worldRedrawRequested = true;
	}
	draw() {
		const worldViewCanvas = this.#worldViewCanvas;
		const viewState = this.#viewStateVar.value;

		// Using hardcoded '/ 2' to make sure coordinate translations work right
		worldViewCanvas.width = worldViewCanvas.clientWidth / 2;
		worldViewCanvas.height = worldViewCanvas.clientHeight / 2;
		this.#refPixPos = {
			x: worldViewCanvas.width / 2,
			y: worldViewCanvas.height / 2,
		};
		const ctx = worldViewCanvas.getContext('2d');
		if( ctx == null ) return;

		ctx.fillStyle = "#121";
		ctx.fillRect(0, 0, worldViewCanvas.width, worldViewCanvas.height);

		ctx.fillStyle = "#232";
		ctx.fillRect(worldViewCanvas.width - 20, worldViewCanvas.height - 20, 20, 20);

		const viewPosition = viewState.position;
		for( const particle of viewState.worldState.particles ) {
			ctx.fillStyle = particle.color;
			const drawPos = worldToPixelPosition(particle.position, viewPosition, this.#refPixPos);
			const drawDiam = particle.diameter * viewPosition.scale;
			const drawRad = drawDiam / 2;
			ctx.fillRect(
				drawPos.x - drawRad,
				drawPos.y - drawRad,
				drawDiam,
				drawDiam,
			);
		}

		ctx.fillStyle = '#8A4';
		let cmIndex = viewState.chatMessages.length-1;
		let cmY = worldViewCanvas.height;
		while( cmIndex >= 0 && cmY > -20 ) {
			const message = viewState.chatMessages[cmIndex];
			const messageHeight = 20;
			cmY -= messageHeight;
			const fromText = message.fromName == undefined || message.fromName.length == 0 ? message.fromClientId : message.fromName;
			const text = fromText + ": " + message.text;
			ctx.fillText(text, 10, cmY);
			--cmIndex;
		}
	}

}

function pickOne<T>(list:T[]) {
	return list[Math.floor(Math.random() * list.length)];
}

export function doP022Demo() {
	function getElement<T>(id:string, expectedClass: new () => T) : T{
		const elem = document.getElementById(id);
		if( elem == undefined ) throw new Error(`Couldn't find element '${id}'`);
		if( !(elem instanceof expectedClass) ) throw new Error(`Expected '${id}' to be ${expectedClass.name} but is ${Object.getPrototypeOf(elem).name}`);
		return elem;
	}

	const clientIdWidget = new SpanWidget(getElement("client-id-span", HTMLSpanElement));
	const cursorPositionWidget = new SpanWidget(getElement("cursor-position-span", HTMLSpanElement));
	const nameInput = getElement("name-input", HTMLInputElement);
	const connectionStatusWidget = new SpanWidget(getElement("connection-status-span", HTMLSpanElement));
	const chatInput = getElement("chat-input", HTMLInputElement);

	const mqttServerUri = "wss://mqtt.synthgen2100.nuke24.net/mqtt";
	const clientId = "sg-p22-web-client-"+(new Date().getTime())+"-"+Math.floor(Math.random()*4294967296);
	const roomId = "sg-p22-dev-room";
	const roomPrefix = `rooms/${roomId}`;
	const spamPrefix = `${roomPrefix}/spam`;
	const roomChatChannel = `${roomPrefix}/chat`;
	const chatStateChannel = `${roomPrefix}/chat/state`;
	const chatUpdateChannel = `${roomPrefix}/chat/update`;
	const worldStateChannel = `${roomPrefix}/world/state`; // World update commits
	const worldUpdateChannel = `${roomPrefix}/world/update`; // World state commmits

	const someFirstNames = [
		"Ralph",
		"Sally",
		"Trayvis",
		"Pickleface",
		"Meowster",
		"Phlegmington",
		"Judy",
		"Sue",
		"Biff",
		"Joe",
		"Samwise",
		"Phil",
		"Bob",
	];
	nameInput.value = pickOne(someFirstNames) + " " + String.fromCharCode("A".charCodeAt(0) + Math.floor(Math.random() * 26));

	clientIdWidget.value = {className: "", text: clientId};
	const connectedVar = new SimpleValueNode(false);
	const connectedAtVar = new SimpleValueNode<Date|undefined>(undefined);

	const worldViewCanvas = getElement("world-view", HTMLCanvasElement);

	const worldStateVar = new SimpleValueNode<WorldState>({
		particles: []
	});
	const chatMessagesVar = new SimpleValueNode<ChatMessage[]>([]);
	const viewStateVar = new P0022ViewStateVariable({
		chatMessages: [],
		position: {x: 0, y:0, scale:24},
		worldState: {
			particles: [],
		}
	}, worldStateVar, chatMessagesVar );

	const p22Gui = new P0022GUI({
		viewStateVar,
		worldViewCanvas,
		cursorPositionWidget
	});



	const willMessage = new Paho.MQTT.Message("disconnected");
	willMessage.destinationName = `clients/${clientId}/status`;

	const connectedMessage = new Paho.MQTT.Message("online");
	connectedMessage.destinationName = `clients/${clientId}/status`;

	const pahoClient = new Paho.MQTT.Client(mqttServerUri, clientId);
	pahoClient.onConnectionLost = onConnectionLost;
	pahoClient.onMessageArrived = onMessageArrived;
	pahoClient.connect({
		userName: "sgp0022-demouser",
		password: "Demouser!",
		onSuccess: onConnect,
		willMessage: willMessage,
	});
	connectionStatusWidget.value = {
		className: "in-progress-task-text",
		text: "Connecting to "+mqttServerUri+"..."
	};

	setInterval(() => {
		if( !connectedVar.value ) return;
		const message = new Paho.MQTT.Message(`# keepalive from ${clientId}; my current time is ${new Date()}`);
		message.destinationName = spamPrefix;
		pahoClient.send(message); 
	}, 5000);
	
	const outgoingMessages : Paho.MQTT.Message[] = [];
	function pokeOutgoingMessageQueue() {
		if( connectedVar.value ) {
			let m;
			while( (m = outgoingMessages.shift()) != undefined ) {
				pahoClient.send(m);
			}
		}
	}

	function sendObject<T>(channelName:string, m:T) {
		sendData(channelName, new TextEncoder().encode(JSON.stringify(m)));
	}
	function sendData(channelName:string, data:Uint8Array, retain=false) {
		console.log(`Sending to ${channelName}`);
		const pahoMessage = new Paho.MQTT.Message(data);
		pahoMessage.destinationName = channelName;
		pahoMessage.retained = retain;
		outgoingMessages.push(pahoMessage);
		pokeOutgoingMessageQueue();
	}

	chatInput.addEventListener("change", (_evt:Event) => {
		const chatMessage : ChatMessage = {
			classRef: "http://ns.nuke24.net/SynthGen2100/P0022/ChatMessage",
			fromName: nameInput.value,
			fromClientId: clientId,
			timestamp: new Date().getTime(), // TODO: Use a shared clock and interpolate
			text: chatInput.value,
		};
		chatInput.value = "";
		// TODO: An object that does these two things for us
		// (this is what chained 'Updater's are for)
		sendObject<ChatMessage>(roomChatChannel, chatMessage);
		chatMessagesVar.update(mergeChatMessageLists(chatMessagesVar.value, [chatMessage]));
	});

	function onConnect() {
		connectedVar.update(true);
		connectedAtVar.value = new Date();
		connectionStatusWidget.value = {
			className: "successful-task-text",
			text: "Connected to "+mqttServerUri,
		}
		// Once a connection has been made, make a subscription and send a message.
		console.log("onConnect");
		pahoClient.send(connectedMessage);
		pahoClient.subscribe(roomPrefix+"/#");
	}

	function onConnectionLost(responseObject:Paho.MQTT.ConnectonLostObject) {
		connectedVar.update(false);
		const disonnectedAt = new Date();
		if( responseObject.errorCode !== 0 ) {
			console.log("onConnectionLost:"+responseObject.errorMessage);
		}
		const connectedAt = connectedAtVar.value;
		connectionStatusWidget.value = {
			className: "failed-task-text",
			text: "Connection lost" + (connectedAt != undefined ? " after " + (disonnectedAt.getTime() - connectedAt.getTime()) : "")
		}
	}

	function onMessageArrived(message:Paho.MQTT.Message) {
		if( message.destinationName.startsWith(spamPrefix) ) return; // Don't need to clutter up console!

		console.log("Received message on channel "+message.destinationName);
		if( message.destinationName == chatStateChannel ) {
			const encodedState = message.payloadBytes

			// TODO
			// Chat messages may be separate from world state
			// but should nontheless use commits so that we can more
			// easily track what has been sent and in what order.
			// So figure out how commit updates will work, and that
			// can be applied to all the different variables. 
			
			let decodedState;
			try {
				decodedState = JSON.parse(new TextDecoder().decode(encodedState));
			} catch( err ) {
				console.error("Failed to decode state message:", err)
				return;
			}

			if( !Array.isArray(decodedState) ) {
				console.error("Malformed incoming chat state is not an array!")
				return;
			}
			chatMessagesVar.update(
				mergeChatMessageLists(chatMessagesVar.value, decodedState)
			);
		} else if( message.destinationName == roomChatChannel && message.payloadString.startsWith("{") ) {
			let decoded;
			try {
				decoded = JSON.parse(message.payloadString);
			} catch( err ) {
				console.error("Failed to decode event message:", err)
				return;
			}
			if( decoded.classRef == "http://ns.nuke24.net/SynthGen2100/P0022/ChatMessage" ) {
				chatMessagesVar.update(
					mergeChatMessageLists(chatMessagesVar.value, [decoded])
				);
			}
		}
		//pahoClient.disconnect(); 
	}
}
