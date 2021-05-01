console.log("Hello from WebAudioDemo.js");

// C-D, matching Ableton Live's layout
let scaleKeyCodes = [65, 87, 83, 69, 68, 70, 84, 71, 89, 72, 85, 74, 75, 79, 76];
let keyBindings = {};
for( index in scaleKeyCodes ) {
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
keyHandler.instrument = instrument;


oscNode.start();

console.log("Created an AudioContext, w00t");
