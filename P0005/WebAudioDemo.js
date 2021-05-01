console.log("Hello from WebAudioDemo.js");

const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

let gainNode = audioCtx.createGain();
gainNode.gain.setValueAtTime(1/16, audioCtx.currentTime);
gainNode.connect(audioCtx.destination);

let oscNode = audioCtx.createOscillator();
oscNode.type = 'square';
oscNode.frequency.setValueAtTime(440, audioCtx.currentTime);
oscNode.connect(gainNode);

oscNode.start();

console.log("Created an AudioContext, w00t");
