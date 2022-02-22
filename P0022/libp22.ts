/// <reference no-default-lib="true"/>
/// <reference lib="dom"/>
/// <reference lib="es2021"/>
/// <reference path="./mqttws31.d.ts"/>

import { ValueWidget, SimpleValueNode } from './value-widgets.ts';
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

export function doP022Demo() {
	interface ChatMessage {
		classRef: "http://ns.nuke24.net/SynthGen2100/P0022/ChatMessage",
		fromName?: string,
		fromClientId: string,
		text: string,
	}
	
	interface WorldState {
		chatMessages: ChatMessage[],
	}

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
	const nameInput = getElement("name-input", HTMLInputElement);
	const connectionStatusWidget = new SpanWidget(getElement("connection-status-span", HTMLSpanElement));
	const chatInput = getElement("chat-input", HTMLInputElement);

	const mqttServerUri = "wss://mqtt.synthgen2100.nuke24.net/mqtt";
	const clientId = "sg-p22-web-client-"+(new Date().getTime())+"-"+Math.floor(Math.random()*4294967296);
	const roomId = "sg-p22-dev-room";
	const spamPrefix = roomId+"/spam";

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
	});
	const isTwosdayVar = new SimpleValueNode(isTwosday());
	const worldRedrawRequested = new SimpleValueNode(false);
	const htSpritePos = new SimpleValueNode({x: 0, y: 0});
	function requestWorldRedraw() {
		if( worldRedrawRequested.value ) return;

		requestAnimationFrame(() => {
			worldRedrawRequested.update(false);

			/** @var {CanvasRenderingContext2D} ctx */
			worldViewCanvas.width = worldViewCanvas.clientWidth;
			worldViewCanvas.height = worldViewCanvas.clientHeight;
			const ctx = worldViewCanvas.getContext('2d');
			if( ctx == null ) return;

			ctx.fillStyle = "#121";
			ctx.fillRect(0, 0, worldViewCanvas.width, worldViewCanvas.height);

			ctx.fillStyle = "#232";
			ctx.fillRect(worldViewCanvas.width - 20, worldViewCanvas.height - 20, 20, 20);

			if( isTwosdayVar.value ) {
				const millis = new Date().getTime();

				ctx.save();
				ctx.translate(worldViewCanvas.width/2, worldViewCanvas.height/2);
				ctx.rotate(360 * (millis & 0xFFFF) / 0x10000);
				const twosdayFontSize = 60;
				ctx.font = twosdayFontSize+"px Arial Black";
				ctx.fillStyle = '#EFE';
				const twosdayText = "2022-02-22";
				const textSize = ctx.measureText(twosdayText);
				//console.log("Twosday text size:", textSize);
				ctx.fillText(twosdayText, -textSize.width/2, twosdayFontSize/3);
				ctx.restore();

				ctx.save();
				ctx.font = (twosdayFontSize*2/3)+"px Arial Black";
				ctx.fillStyle = '#EFE';
				ctx.translate(worldViewCanvas.width/2+htSpritePos.value.x, worldViewCanvas.height/2+htSpritePos.value.y);
				ctx.rotate(-360 * (millis & 0xFFFFF) / 0x100000)
				ctx.fillText("Happy twos-day!", -100, twosdayFontSize/2);
				ctx.restore();

				htSpritePos.update({
					x: 200 * Math.sin(Math.PI * 2 * (millis & 0xFFFF) / 0x10000),
					y: 200 * Math.cos(Math.PI * 2 * (millis &  0xFFF) /  0x1000),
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
	requestWorldRedraw();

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

	const outgoingMessages : Paho.MQTT.Message[] = [];
	function pokeOutgoingMessageQueue() {
		if( connectedVar.value ) {
			let m;
			while( (m = outgoingMessages.shift()) != undefined ) {
				pahoClient.send(m);
			}
		}
	}

	function sendRoomMessage(roomId:string, m:Record<string,unknown>) {
		const pahoMessage = new Paho.MQTT.Message(JSON.stringify(m));
		pahoMessage.destinationName = roomId;
		outgoingMessages.push(pahoMessage);
		pokeOutgoingMessageQueue();
	}

	chatInput.addEventListener("change", (_evt:Event) => {
		sendRoomMessage(roomId, {
			classRef: "http://ns.nuke24.net/SynthGen2100/P0022/ChatMessage",
			fromName: nameInput.value,
			fromClientId: clientId,
			text: chatInput.value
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
		pahoClient.subscribe(roomId+"/#");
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

		console.log("onMessageArrived: "+message.destinationName+" "+message.payloadString);
		if( message.destinationName == roomId && message.payloadString.startsWith("{") ) {
			let decoded;
			try {
				decoded = JSON.parse(message.payloadString);
			} catch( err ) {
				console.error("Failed to decode message:", err)
				return;
			}
			if( decoded.classRef == "http://ns.nuke24.net/SynthGen2100/P0022/ChatMessage" ) {
				worldStateVar.update({
					...worldStateVar.value,
					chatMessages: worldStateVar.value.chatMessages.concat([decoded]),
				});
			}
		}
		//pahoClient.disconnect(); 
	}
}
