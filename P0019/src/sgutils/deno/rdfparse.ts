// No imports allowed!
// Because I want this to be useable from both regular TypeScript and Deno.

interface RDFObject {
	[attr:string] : RDFValue[]
}

type RDFValue = RDFObject | string | null;

export enum XMLPieceType {
	TEXT = "http://ns.nuke24.net/SynthGen2100/P0019/XMLParse/Piece/Text",
	OPEN_TAG = "http://ns.nuke24.net/SynthGen2100/P0019/XMLParse/Piece/OpenTag",
	SELF_CLOSING_TAG = "http://ns.nuke24.net/SynthGen2100/P0019/XMLParse/Piece/SelfClosingTag",
	CLOSE_TAG = "http://ns.nuke24.net/SynthGen2100/P0019/XMLParse/Piece/CloseTag",
	ATTRIBUTE = "http://ns.nuke24.net/SynthGen2100/P0019/XMLParse/Piece/TagSelfClose",
	EOF = "http://ns.nuke24.net/SynthGen2100/P0019/XMLParse/Piece/EOF",
}

interface XMLTagOpen {
	classRef : XMLPieceType.OPEN_TAG,
	tagName : string,
}
interface XMLAttribute {
	classRef : XMLPieceType.ATTRIBUTE,
	name : string,
	value: string,
}
interface XMLTagSelfClose {
	classRef : XMLPieceType.SELF_CLOSING_TAG,
	tagName : string,
}
interface XMLTagClose {
	classRef : XMLPieceType.SELF_CLOSING_TAG,
	tagName : string,
}
interface XMLText {
	classRef : XMLPieceType.TEXT,
	value : string
}

interface EOF {
	classRef: XMLPieceType.EOF,
}

export const EOF_INSTANCE : EOF = { classRef: XMLPieceType.EOF };

export function isEof(item:any) : item is EOF {
	return typeof(item) == "object" && item.classRef == XMLPieceType.EOF;
}

enum XMLParseState {
	TEXT,
	TAG, // Just read '<' -- expecting '/' or tag name
	CLOSE_TAG_NAME, // Read '</', expecting tag name
	SELF_CLOSING_ANGLE, // Read '/', expecting '>'
	OPEN_TAG_NAME, // Reading tag name into textBuffer
	TAG_SPACE, // Expecting whitespace, '/>' or '>'
	TAG_ATTRIBUTES, // Expecting whitespace, attribute name, 
	TAG_ATTRIBUTE_NAME, // Reading attribute name into textBuffer
	TAG_ATTRIBUTE_OPEN_QUOTE, // Ready to read a double-quote
	TAG_ATTRIBUTE_VALUE, // Somewhere inside the value, which is going into textBuffer
}

type ParseCallback<T> = (value:T|EOF) => void;

export type XMLPiece = XMLTagOpen | XMLAttribute | XMLTagSelfClose | XMLTagClose | XMLText;

export function xmlDecodeText(xmlText:string) : string {
	return xmlText.replaceAll('&quot;','"').replaceAll('&apos;',"'").replace('&lt;','<').replaceAll('&gt;','>').replaceAll('&amp;','&');
	// TODO: Do it in such a way that we can complain about unrecognized entities
}
export function xmlEncodeText(text:string) : string {
	return text.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
}
export function xmlEncodeAttributeValue(text:string) : string {
	return xmlEncodeText(text).replaceAll('"','&quot;');
}

// My standard SourceLocation structure.
// Don't change names unless you're okay with losing out on
// compatibility with Game21 and TOGVM SourceLocations.
interface SourceLocation {
	filename: string,
	lineNumber: number,
	columnNumber: number,
	
	// This part's extra
	comment?: string,
}

function sourceLocationPlus(sl:SourceLocation, text:string) {
	let nl;
	let currentOffset = 0;
	let currentLineNumber = sl.lineNumber;
	let currentColumnNumber = sl.columnNumber;
	nl = text.indexOf("\n", currentOffset);
	while( nl != -1 ) {
		currentOffset = nl+1;
		nl = text.indexOf("\n", currentOffset);
		++currentLineNumber;
		currentColumnNumber = 0;
	}
	currentColumnNumber += text.length - currentOffset;
	return {
		filename: sl.filename,
		lineNumber: currentLineNumber,
		columnNumber: currentColumnNumber
	}
}

function sourceLocationToString(sl:SourceLocation) : string {
	return sl.filename+":"+sl.lineNumber+","+sl.columnNumber + (sl.comment ? ` (${sl.comment})` : '');
}

export class XMLParser {
	state : XMLParseState = XMLParseState.TEXT;
	tagName : string|undefined;
	textBuffer : string = "";
	
	constructor(protected pieceCallback:ParseCallback<XMLPiece>, protected sourceLocation:SourceLocation) {}
	
	protected takeTakeableXmlText() {
		let lastAmp = this.textBuffer.lastIndexOf('&');
		let takeableTo;
		if( lastAmp != -1 ) {
			let lastSemicolon = this.textBuffer.lastIndexOf(';');
			if( lastSemicolon < lastAmp ) {
				takeableTo = lastAmp;
			} else {
				takeableTo = this.textBuffer.length;
			}
		} else {
			takeableTo = this.textBuffer.length;
		}
		let taken = this.textBuffer.substring(0, takeableTo);
		this.textBuffer = this.textBuffer.substring(takeableTo);
		return taken;
	}
	
	protected flushFlushableText() {
		if( this.state != XMLParseState.TEXT ) {
			throw new Error(`flushFlushableText called when XMLParser#state = ${this.state}`);
		}
		this.pieceCallback({
			classRef: XMLPieceType.TEXT,
			value: xmlDecodeText(this.takeTakeableXmlText()),
		});
	}
	
	protected assertTextBufferEmpty() {
		if( this.textBuffer.length > 0 ) {
			throw new Error(`Invalid XML text at ${sourceLocationToString(this.sourceLocation)}: \"${+this.textBuffer}\"`);
		}
	}
	
	protected bufferTextAndAdjustSourceLocation(text:string) {
		this.textBuffer += text;
		this.sourceLocation = sourceLocationPlus(this.sourceLocation, text);
		this.flushFlushableText();
	}
	
	feed(input:string|EOF) {
		if( isEof(input) ) {
			this.sourceLocation.comment = "end of file";
			this.assertTextBufferEmpty();
			this.pieceCallback(input);
			return;
		}
		
		let offset = 0;
		while( offset < input.length ) {
			switch( this.state ) {
			case XMLParseState.TEXT:
			{
				let nextAngle = input.indexOf('<', offset);
				if( nextAngle == -1 ) {
					this.bufferTextAndAdjustSourceLocation(input.substring(offset));
					return;
				} else {
					this.bufferTextAndAdjustSourceLocation(input.substring(offset, nextAngle));
					this.assertTextBufferEmpty();
					offset = nextAngle+1;
					this.state = XMLParseState.TAG;
				}
				break;
			}
			default:
				throw new Error("XMLParser doesn't yet know how to handle state: "+this.state);
				// TODO
			}
		}
	}
}
