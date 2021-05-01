"use strict";

console.log("Hello from WebAudioDemo.js");

// C-D, matching Ableton Live's layout
let scaleKeyCodes = [65, 87, 83, 69, 68, 70, 84, 71, 89, 72, 85, 74, 75, 79, 76];
let keyBindings = {};
for( let index in scaleKeyCodes ) {
	keyBindings[scaleKeyCodes[index]] = {type: "note", noteIndex: +index};
}
keyBindings[90] = {type: "change-root-note", noteDelta: -12};
keyBindings[88] = {type: "change-root-note", noteDelta: +12};

class KeyHandler {
	constructor(bindings) {
		this.bindings = bindings;
		this.rootNoteIndex = 60; // 'c4'
		this.isntrument = null;
	}
	handleKeyEvent( e, isDown ) {
		let keyCode = e.keyCode;
		let binding = this.bindings[keyCode];
		if( binding == undefined ) {
			console.log("Unbound key: "+keyCode);
			return;
		}
		console.log(binding);
		if( binding.type == "note" ) {
			if( this.instrument ) {
				this.instrument.event( {type: (isDown ? "noteon" : "noteoff"), noteIndex: this.rootNoteIndex + binding.noteIndex} );
			}
		} else if( binding.type == "change-root-note" ) {
			this.rootNoteIndex += binding.noteDelta;
		}
	}
}

let keyHandler = new KeyHandler(keyBindings);

window.addEventListener('keydown', e => keyHandler.handleKeyEvent(e, true));
window.addEventListener('keyup', e => keyHandler.handleKeyEvent(e, false));

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

let gainNode = audioCtx.createGain();
gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
gainNode.connect(audioCtx.destination);

let oscNode = audioCtx.createOscillator();
oscNode.type = 'square';
oscNode.frequency.setValueAtTime(440, audioCtx.currentTime);
oscNode.connect(gainNode);
let instrument = {
	event( evt ) {
		if( evt.type == "noteon" ) {
			oscNode.frequency.setValueAtTime(440 * Math.pow(2, (evt.noteIndex - 69) / 12), audioCtx.currentTime);
			gainNode.gain.setValueAtTime(1/16, audioCtx.currentTime);
		} else if( evt.type == "noteoff" ) {
			gainNode.gain.setValueAtTime(0, audioCtx.currentTime);
		}
	}
}

function parseMidiMessage(midiMessage) {
	switch( midiMessage[0] ) {
	case 144:
		return { type: "noteon", noteIndex: midiMessage[1], velocity: midiMessage[2] / 127 };
	case 128:
		return { type: "noteoff", noteIndex: midiMessage[1], velocity: midiMessage[2] / 127 };
	default:
		return null;
	}
}

keyHandler.instrument = instrument;

// To get Web MIDI to work in Firefox, you gotta install:
// - https://jazz-soft.net/download/Jazz-Plugin/
// - https://addons.mozilla.org/en-US/firefox/addon/jazz-midi/
// - https://addons.mozilla.org/en-US/firefox/addon/web-midi-api/
if( navigator.requestMIDIAccess ) navigator.requestMIDIAccess().then( (midiAccess) => {
	console.log("Got MIDI access");
	console.log("There are "+midiAccess.inputs.size+" MIDI inputs");
	midiAccess.inputs.forEach( (port,key) => {
		port.onmidimessage = (midiMessage) => {
			let event = parseMidiMessage(midiMessage.data);
			console.log("MIDI message "+midiMessage.data+" -> "+event);
			if( event ) instrument.event(event);
		}
	});
}, (err) => {
	console.log("Failed to get MIDI access");
});


oscNode.start();

console.log("Created an AudioContext, w00t");
