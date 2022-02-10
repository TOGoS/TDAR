"use strict";

console.log("Hello from WebAudioDemo.js");

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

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
				this.instrument.event( {
					type: (isDown ? "noteon" : "noteoff"),
					noteIndex: this.rootNoteIndex + binding.noteIndex,
					velocity: 0.5,
					time: audioCtx.currentTime
				} );
			}
		} else if( binding.type == "change-root-note" ) {
			this.rootNoteIndex += binding.noteDelta;
		}
	}
}

let keyHandler = new KeyHandler(keyBindings);

window.addEventListener('keydown', e => keyHandler.handleKeyEvent(e, true));
window.addEventListener('keyup', e => keyHandler.handleKeyEvent(e, false));

class PolySynth {
	constructor() {
		this.voices = {};
		this.noteVoiceIds = {};
		this.destinations = [];
		this.nextVoiceId = 1;
	}

	cleanUp() {
		let activeVoiceCount = 0;
		for( let v in this.voices ) {
			if( this.voices[v].isDone() ) {
				this.voices[v].disconnect();
				delete this.voices[v];
			} else {
				++activeVoiceCount;
			}
		}
		//console.log("There are "+activeVoiceCount+" active voices");
	}

	noteOn(freq, vel, time) {
		this.cleanUp();

		let voiceId = this.nextVoiceId;
		++this.nextVoiceId;

		let gainNode = audioCtx.createGain();
		gainNode.gain.setValueAtTime(vel / 16, time);
		let sustainLevel = vel / 64;
		gainNode.gain.exponentialRampToValueAtTime(sustainLevel, time + 0.2);
		
		let oscNode = audioCtx.createOscillator();
		oscNode.type = 'square';
		oscNode.frequency.setValueAtTime(freq, time);
		oscNode.connect(gainNode);
		oscNode.start();

		let polySynth = this;

		// Not how this will actually work
		this.voices[voiceId] = {
			oscNode: oscNode,
			gainNode: gainNode,
			noteOff(time) {
				this.gainNode.gain.setValueAtTime(this.gainNode.gain.value, time);
				this.gainNode.gain.exponentialRampToValueAtTime(0.0001, time + 0.8);
				this.gainNode.gain.linearRampToValueAtTime(0, time + 0.8);
			},
			isDone() {
				this.gainNode.gain.value == 0;
			},
			disconnect() {
				this.oscNode.disconnect();
				this.oscNode.stop();
				this.gainNode.disconnect();
			}
		}

		for( let d in this.destinations ) {
			gainNode.connect(this.destinations[d]);
		}
		return voiceId;
	}

	noteOff(voiceId, time) {
		let voice = this.voices[voiceId];
		if( voice ) {
			voice.noteOff(time);
			delete this.voices[voiceId];
		}
	}

	event( evt ) {
		if( evt.type == "noteon" ) {
			this.noteOff(this.noteVoiceIds[evt.noteIndex], evt.time);
			this.noteVoiceIds[evt.noteIndex] = this.noteOn(440 * Math.pow(2, (evt.noteIndex - 69) / 12), evt.velocity, evt.time);
		} else if( evt.type == "noteoff" ) {
			this.noteOff(this.noteVoiceIds[evt.noteIndex], evt.time);
		}
	}
	
	connect(dest) {
		this.destinations.add(dest);
	}
}

let instrument = new PolySynth();
instrument.destinations = [audioCtx.destination];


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
			event.time = audioCtx.currentTime;
			//console.log("MIDI message "+midiMessage.data+" -> "+event);
			if( event ) instrument.event(event);
		}
	});
}, (err) => {
	console.log("Failed to get MIDI access");
});

console.log("Created an AudioContext, w00t");
