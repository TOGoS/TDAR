/// <reference no-default-lib="true"/>
/// <reference lib="dom"/>
/// <reference lib="es2021"/>
/// <reference path="./mqttws31.d.ts"/>

import { ValueWidget, SimpleValueNode } from './value-widgets.ts';
import { Commit, StateCommit } from './Commit.ts';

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
	chatMessages: ChatMessage[];
	particles: Particle[];
}

interface WorldUpdate {
	newChatMessages?: ChatMessage[],
}

import { BITPRINT_ALGORITHM as SOME_HASH_ALGO } from 'SGP0019PACKAGES/tdccu@0.1/hash.ts';

type P22CommitID = string & {
	[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/SynthGen2100/P0022/CommitID";
};
type P22WorldCommit = Commit<WorldState, WorldUpdate, P22CommitID>;
type P22WorldStateCommit = StateCommit<WorldState, WorldUpdate, P22CommitID>;

type CommitInfo<C, CID> = {
	id: CID;
	encodedCommmit: Uint8Array,
	commit: C;
};

function identifyBlob(data:Uint8Array) : string {
	const hasher = SOME_HASH_ALGO.createHasher();
	hasher.update(new TextEncoder().encode(JSON.stringify(data)));
	return SOME_HASH_ALGO.getUrn(new Uint8Array(hasher.digest()));
}
function identifyObjectEncodedBy(data:Uint8Array) : string {
	return identifyBlob(data) + "#";
}

type P22WSCI = CommitInfo<P22WorldStateCommit, P22CommitID>;

function newCommitInfo<C>(newCommit:C) : CommitInfo<C, P22CommitID> {
	const newCommitData = new TextEncoder().encode(JSON.stringify(newCommit));
	const newCommitId = identifyObjectEncodedBy(newCommitData);
	return {
		id: newCommitId,
		encodedCommmit: newCommitData,
		commit: newCommit,
	};
}

// Very wrong, not a real merge, lol
function mergeCommits(a:P22WSCI, b:P22WSCI) : P22WSCI {
	if( a.commit.level != b.commit.level ) {
		console.error("Commit level mismatch", a, b);
		throw new Error("Merging commits of different levels not implemented");
	}
	// Lmao really none of this is implemented.
	const mergedChatMessages = mergeChatMessageLists(
		a.commit.state.chatMessages, b.commit.state.chatMessages
	);
	if( mergedChatMessages.length == a.commit.state.chatMessages.length ) return a;
	if( mergedChatMessages.length == b.commit.state.chatMessages.length ) return b;
	return newCommitInfo({
		level: a.commit.level,
		sequenceNumber: Math.max(a.commit.sequenceNumber, b.commit.sequenceNumber) + 1,		
		parentIds: [a.id, b.id],
		state: {
			...a.commit.state,
			chatMessages: mergedChatMessages,
		}
	})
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

export function doP022Demo() {
	function getElement<T>(id:string, expectedClass: new () => T) : T{
		const elem = document.getElementById(id);
		if( elem == undefined ) throw new Error(`Couldn't find element '${id}'`);
		if( !(elem instanceof expectedClass) ) throw new Error(`Expected '${id}' to be ${expectedClass.name} but is ${Object.getPrototypeOf(elem).name}`);
		return elem;
	}

	function pickOne<T>(list:T[]) {
		return list[Math.floor(Math.random() * list.length)];
	}

	function isTwosday() {
		const curdate = new Date();
		return curdate.getFullYear() == 2022 && curdate.getMonth() == 1 && curdate.getDate() == 22;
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
	const roomUpdateChannel = `${roomPrefix}/update`; // World update commits
	const roomStateChannel = `${roomPrefix}/state`; // World state commmits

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
	const worldStateVar = new SimpleValueNode<WorldState>({
		chatMessages: [],
		particles: [
			{
				color: "#FFF",
				position: {x:4, y:-4},
				diameter: 3,
			},
			{
				color: "#8F8",
				position: {x:10, y:3},
				diameter: 2,
			},
			{
				color: "#F88",
				position: {x:-5, y:3},
				diameter: 1,
			},
			{
				color: "#88F",
				position: {x:-1, y:+2},
				diameter: 1,
			},
			{
				color: "#88F",
				position: {x:-3, y:+8},
				diameter: 1,
			},
		]
	});

	function applyUpdateLocally(update:WorldUpdate) {
		console.log("Updating local state", update);
		if( update.newChatMessages ) {
			const chatMessages = mergeChatMessageLists(worldStateVar.value.chatMessages, update.newChatMessages);

			// TODO: Need to map out the relationships between these variables lmao this is a mess

			if( worldStateVar.value.chatMessages.length == chatMessages.length ) {
				console.log("No new chat messages added!")
				// No update!
				return;
			}

			console.log("New chat messages added!  Updating world state...")

			const newWorldState = {
				...worldStateVar.value,
				chatMessages
			};
			
			worldStateVar.update(newWorldState);

			// TEMPORARY SETUP
			const prevLocalCommitInfo = localCommitInfoVar.value;
			const newCommit = {
				level: 1,
				parentIds: prevLocalCommitInfo ? [prevLocalCommitInfo.id] : [],
				sequenceNumber: (prevLocalCommitInfo?.commit?.sequenceNumber ?? 0) + 1,
				state: newWorldState,
			};
			localCommitInfoVar.update(newCommitInfo(newCommit));
		}
	}

	/** World position of center of view */
	const viewPositionVar = new SimpleValueNode<ViewPosition>({
		x: 0, y: 0, scale: 24,
	});
	/** Client position of cursor */
	const cursorPositionVar = new SimpleValueNode<{clientX:number, clientY:number}>({clientX: 0, clientY: 0});
	const isTwosdayVar = new SimpleValueNode(isTwosday());
	const worldRedrawRequested = new SimpleValueNode(false);
	const htSpritePos = new SimpleValueNode({x: 0, y: 0});

	function worldToPixelPosition(pos:Vector2D<number>, viewPosition:ViewPosition) {
		const originPixelX = worldViewCanvas.width  / 2;
		const originPixelY = worldViewCanvas.height / 2;
		return {
			x: (pos.x - viewPosition.x) * viewPosition.scale + originPixelX,
			y: (pos.y - viewPosition.y) * viewPosition.scale + originPixelY,
		};
	}

	function requestWorldRedraw() {
		if( worldRedrawRequested.value ) return;
		
		requestAnimationFrame(() => {
			worldRedrawRequested.update(false);

			// Using hardcoded '/ 2' to make sure coordinate translations work right
			worldViewCanvas.width = worldViewCanvas.clientWidth / 2;
			worldViewCanvas.height = worldViewCanvas.clientHeight / 2;
			const ctx = worldViewCanvas.getContext('2d');
			if( ctx == null ) return;

			ctx.fillStyle = "#121";
			ctx.fillRect(0, 0, worldViewCanvas.width, worldViewCanvas.height);

			ctx.fillStyle = "#232";
			ctx.fillRect(worldViewCanvas.width - 20, worldViewCanvas.height - 20, 20, 20);

			const viewPosition = viewPositionVar.value;
			for( const particle of worldStateVar.value.particles ) {
				ctx.fillStyle = particle.color;
				const drawPos = worldToPixelPosition(particle.position, viewPosition);
				const drawDiam = particle.diameter * viewPosition.scale;
				const drawRad = drawDiam / 2;
				ctx.fillRect(
					drawPos.x - drawRad,
					drawPos.y - drawRad,
					drawDiam,
					drawDiam,
				);
			}

			if( isTwosdayVar.value ) {
				const millis = new Date().getTime();

				const twosDrawPos = worldToPixelPosition({x:0, y:0}, viewPosition);

				ctx.save();
				ctx.translate(twosDrawPos.x, twosDrawPos.y);
				ctx.rotate(360 * (millis & 0xFFFF) / 0x10000);
				const twosdayFontSize = 3;
				ctx.font = twosdayFontSize*viewPosition.scale+"px Arial Black";
				ctx.fillStyle = '#EFE';
				const twosdayText = "2022-02-22";
				const textSize = ctx.measureText(twosdayText);
				//console.log("Twosday text size:", textSize);
				ctx.fillText(twosdayText, -textSize.width/2, twosdayFontSize * viewPosition.scale / 3);
				ctx.restore();

				ctx.save();
				ctx.font = (twosdayFontSize*viewPosition.scale*2/3)+"px Arial Black";
				ctx.fillStyle = '#EFE';
				const happyDrawPos = worldToPixelPosition(htSpritePos.value, viewPositionVar.value);
				ctx.translate(happyDrawPos.x, happyDrawPos.y);
				ctx.rotate(-360 * (millis & 0xFFFFF) / 0x100000)
				ctx.fillText("Happy twos-day!", -1.5 * viewPosition.scale, -1 * viewPosition.scale);
				ctx.restore();

				htSpritePos.update({
					x: 10 * Math.sin(Math.PI * 2 * (millis & 0xFFFF) / 0x10000),
					y: 10 * Math.cos(Math.PI * 2 * (millis &  0xFFF) /  0x1000),
				});

				setTimeout(() => requestWorldRedraw());
			}

			ctx.fillStyle = '#8A4';
			let cmIndex = worldStateVar.value.chatMessages.length-1;
			let cmY = worldViewCanvas.height;
			while( cmIndex >= 0 && cmY > -20 ) {
				const message = worldStateVar.value.chatMessages[cmIndex];
				const messageHeight = 20;
				cmY -= messageHeight;
				const fromText = message.fromName == undefined || message.fromName.length == 0 ? message.fromClientId : message.fromName;
				const text = fromText + ": " + message.text;
				ctx.fillText(text, 10, cmY);
				--cmIndex;
			}
		});
		worldRedrawRequested.update(true);
	}

	const worldViewCanvas = getElement("world-view", HTMLCanvasElement);
	worldStateVar.addEventListener("change", (_evt) => { requestWorldRedraw(); });
	isTwosdayVar.addEventListener("change", (_evt) => { requestWorldRedraw(); });
	viewPositionVar.addEventListener("change", (_evt) => {
		requestWorldRedraw();
		updateCursorPosition();
	});
	requestWorldRedraw();

	const viewDragOriginVar = new SimpleValueNode<Vector2D<number>|undefined>(undefined);

	function getOriginPixelPosition() : Vector2D<number> {
		return {
			x: worldViewCanvas.width  / 2,
			y: worldViewCanvas.height / 2,
		};
	}

	function getWorldPositionAtPixelPosition(ppos:Vector2D<number>) : Vector2D<number> {
		const origin = viewPositionVar.value;
		const originPixel = getOriginPixelPosition();
		return {
			x: origin.x + (ppos.x - originPixel.x) / origin.scale,
			y: origin.y + (ppos.y - originPixel.y) / origin.scale,
		}
	}
	function getPixelPositionOfMouseEvent(evt:{clientX: number, clientY: number}) : Vector2D<number> {
		return {
			x: (evt.clientX - worldViewCanvas.clientLeft) * worldViewCanvas.width / worldViewCanvas.clientWidth,
			y: (evt.clientY - worldViewCanvas.clientTop) * worldViewCanvas.height / worldViewCanvas.clientHeight,
		}
	}
	function getWorldPositionOfMouseEvent(evt:{clientX: number, clientY: number}) : Vector2D<number> {
		return getWorldPositionAtPixelPosition(getPixelPositionOfMouseEvent(evt));
	}

	function updateCursorPosition() {
		const cursorWorldPos = getWorldPositionOfMouseEvent(cursorPositionVar.value);
		cursorPositionWidget.value = {
			className: "",
			text: `${cursorWorldPos.x.toFixed(2)}, ${cursorWorldPos.y.toFixed(2)}`,
		}
	}
	cursorPositionVar.addEventListener("change", (_evt) => {
		updateCursorPosition();
	});

	worldViewCanvas.addEventListener("mousemove", (evt:MouseEvent) => {
		cursorPositionVar.update({clientX: evt.clientX, clientY: evt.clientY});
	});

	worldViewCanvas.addEventListener("wheel", (evt:WheelEvent) => {
		const pos = viewPositionVar.value;
		const cursorWorldPos = getWorldPositionOfMouseEvent(evt);
		const cursorPixelPos = getPixelPositionOfMouseEvent(evt);
		const originPixelPos = getOriginPixelPosition();
		const newScale = pos.scale * (2 ** (-evt.deltaY / 128));
		viewPositionVar.update({
			x: cursorWorldPos.x - (cursorPixelPos.x - originPixelPos.x) / newScale,
			y: cursorWorldPos.y - (cursorPixelPos.y - originPixelPos.y) / newScale,
			scale: newScale
		});
		evt.stopImmediatePropagation();
	});

	addDragTracker(worldViewCanvas, 1, (event:ViewDragEvent) => {
		if( event.status == "grab" ) {
			viewDragOriginVar.update(getWorldPositionOfMouseEvent(event));
		} else {
			const dragOrigin = viewDragOriginVar.value;
			const currentScale = viewPositionVar.value.scale;
			if( dragOrigin == undefined ) return;
			// Set such that the drag origin is now at the given screen location
			// Offset of the grabbed position from the center:
			const offset = {
				x: (event.clientX - worldViewCanvas.clientLeft - worldViewCanvas.clientWidth / 2) * worldViewCanvas.width  / worldViewCanvas.clientWidth  / currentScale,
				y: (event.clientY - worldViewCanvas.clientTop - worldViewCanvas.clientHeight / 2) * worldViewCanvas.height / worldViewCanvas.clientHeight / currentScale,
			}
			viewPositionVar.update({
				x: dragOrigin.x - offset.x,
				y: dragOrigin.y - offset.y,
				scale: currentScale,
			})
			if( event.status == "release" ) {
				viewDragOriginVar.update(undefined);
			}
		}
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
		isTwosdayVar.update(isTwosday());

		if( !connectedVar.value ) return;
		const message = new Paho.MQTT.Message(`# keepalive from ${clientId}; my current time is ${new Date()}`);
		message.destinationName = spamPrefix;
		pahoClient.send(message); 
	}, 5000);

	type IncomingCommitInfo<C,CID> = CommitInfo<C,CID> & {
		received: number;
	};

	const incomingCommitInfoVar = new SimpleValueNode<IncomingCommitInfo<P22WorldStateCommit,P22CommitID>|undefined>(undefined);
	const localCommitInfoVar = new SimpleValueNode<CommitInfo<P22WorldStateCommit,P22CommitID>|undefined>(undefined);

	incomingCommitInfoVar.addEventListener("change", (_evt) => {
		console.log("New incoming commit:", incomingCommitInfoVar.value?.commit);
		const incomingCommitInfo = incomingCommitInfoVar.value;
		const localCommitInfo = localCommitInfoVar.value;
		if( incomingCommitInfo ) {
			if( localCommitInfo ) {
				const merged = mergeCommits(incomingCommitInfo, localCommitInfo);
				if( merged === localCommitInfo ) {
					console.log("Merged incoming commit was a no-op; sequence number "+merged.commit.sequenceNumber);
				} else {
					console.log("Merged incoming commit; sequence number "+merged.commit.sequenceNumber);
					localCommitInfoVar.value = merged;
					worldStateVar.update(merged.commit.state);
				}
			} else {
				console.log("Replacing local with incoming")
				localCommitInfoVar.value = incomingCommitInfo;
				worldStateVar.update(incomingCommitInfo.commit.state);
			}
		} else {
			console.log("incomingCommitInfo was null so not merging/updating local");
		}
	});
	localCommitInfoVar.addEventListener("change", () => {
		console.log("New local commit:", localCommitInfoVar.value?.commit);
	});

	setInterval(() => {
		// Idea here is to update the snapshot state once in a while
		// if somebody else hasn't already done it.
		const localCommit = localCommitInfoVar.value;
		if( localCommit != undefined && (
			incomingCommitInfoVar.value == null ||
			(
				// Really want 'doesn't include our latest', but that's for later
				incomingCommitInfoVar.value.commit.sequenceNumber < localCommit.commit.sequenceNumber
			)
		) ) {
			console.log("Seems like time to publish world state");
			sendData(roomStateChannel, localCommit.encodedCommmit, true);
		}
	}, 5000)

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
		sendObject<ChatMessage>(roomChatChannel, chatMessage);
		applyUpdateLocally({
			newChatMessages: [chatMessage]
		});
		chatInput.value = "";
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
		if( message.destinationName == roomStateChannel ) {
			const encodedCommit = message.payloadBytes
			const id = identifyObjectEncodedBy(message.payloadBytes);
			
			let decodedState;
			try {
				decodedState = JSON.parse(new TextDecoder().decode(encodedCommit));
			} catch( err ) {
				console.error("Failed to decode state message:", err)
				return;
			}

			if( decodedState.commit ) {
				console.error("Malformed incoming state has its own 'commit'; probably wrong!")
				return;
			}
			if( decodedState.level == undefined ) {
				console.error("Malformed incoming state doesn't have a level")
				return;
			}
			if( decodedState.sequenceNumber == undefined ) {
				console.error("Malformed incoming state doesn't have a sequenceNumber")
				return;
			}

			const incomingCommitInfo = {
				id,
				received: new Date().getTime(),
				encodedCommmit: encodedCommit,
				commit: decodedState,
			};

			// TODO: Validate that it is valid world state I suppose
			incomingCommitInfoVar.update(incomingCommitInfo);


		} else if( message.destinationName == roomChatChannel && message.payloadString.startsWith("{") ) {
			let decoded;
			try {
				decoded = JSON.parse(message.payloadString);
			} catch( err ) {
				console.error("Failed to decode event message:", err)
				return;
			}
			if( decoded.classRef == "http://ns.nuke24.net/SynthGen2100/P0022/ChatMessage" ) {
				applyUpdateLocally({
					newChatMessages: [decoded]
				});
			}
		}
		//pahoClient.disconnect(); 
	}
}
