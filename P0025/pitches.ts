type MIDINoteOffset = number;
type MIDINoteNumber = number;
type AbsolutePitch = number;
type RelativePitch = number;

export interface NoteInfo {
	name? : string;
	midiNoteNumber : MIDINoteNumber;
	frequency : AbsolutePitch;
}

function noteOffset(noteName: string) : MIDINoteOffset {
	noteName = noteName.replace("flat", "\u{266d}");
	noteName = noteName.replace("_", "\u{266d}");
	noteName = noteName.replace("#", "\u{266f}");
	noteName = noteName.replace("sharp", "\u{266f}");

	switch(noteName) {
	case "c": return 3;
	case "c\u{266f}": case "d\u{266d}": return 4;
	case "d": return 5;
	case "d\u{266f}": case "e\u{266d}": return 6;
	case "e": return 7;
	case "f": return 8;
	case "f\u{266f}": case "g\u{266d}": return 9;
	case "g": return 10;
	case "g\u{266f}": case  "a\u{266d}": return 11;
	case "a": return 12;
	case "a\u{266f}": case "b\u{266d}": return 13;
	case "b": return 14;
	default:
		throw new Error("Invalid note name: '"+noteName+"'");
	}
}

const noteNames = ["c","c\u{266f}","d","d\u{266f}","e","f","f\u{266f}","g","g\u{266f}","a","a\u{266f}","b"];

function midiNoteInfo(name:string, midiNoteNumber:MIDINoteNumber) : NoteInfo {
	return {
		name,
		midiNoteNumber,
		frequency: 440 * semitonesToRelativeFrequency(midiNoteNumber - 69)
	}
}

export const C4 = midiNoteInfo("C4", 60);
export const A4 = midiNoteInfo("A4", 69);

if( A4.frequency != 440 ) throw new Error("A4 messed up");
if( Math.round(C4.frequency*100) != 26163 ) throw new Error("C4 messed up");

export function octavesToRelativeFrequency(octaves: number) : RelativePitch {
	return 2 ** octaves;
}
export function semitonesToRelativeFrequency(semitones: number) : RelativePitch {
	return octavesToRelativeFrequency(semitones / 12.0);
}

export function parseNote(noteName: string) : NoteInfo {
	const m = /^([a-g](?:[#_\u266f\u266d]|sharp|flat)?)([+-]?\d+)$/i.exec(noteName);
	if( m == undefined ) {
		throw new Error(`Failed to parse note name: "${noteName}"`);
	}
	const offset = noteOffset(m[1].toLowerCase());
	const midiNoteNumber = offset + 9 + 12 * (+m[2]);
	return midiNoteInfo(
		noteName, midiNoteNumber
	);
}

if( parseNote("A4").midiNoteNumber != A4.midiNoteNumber ) throw new Error("Parsing 'A4' messed up");
if( parseNote("C4").midiNoteNumber != C4.midiNoteNumber ) throw new Error("Parsing 'C4' messed up");

if( import.meta.main ) {
	for( let octave=-4; octave<8; ++octave ) {
		for( const noteName of noteNames ) {
			const info = parseNote(`${noteName}${octave}`);
			console.log(`${info.name}, ${info.midiNoteNumber}, ${info.frequency}`);
		}
	}
}
