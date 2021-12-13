// No imports allowed!
// Because I want this to be useable from both regular TypeScript and Deno.
// Maybe a better solution would be to have a compilation step that translates Deno imports.
// Anyway.

// My standard SourceLocation structure.
// Don't change names unless you're okay with losing out on
// compatibility with Game21 and TOGVM SourceLocations.
export interface SourceLocation {
	filename: string,
	lineNumber: number,
	columnNumber: number,
}

interface RDFObject {
	[attr:string] : RDFValue[]
}

type RDFValue = RDFObject | string | null;

//// Low-level XML fragment types

export enum XMLPieceType {
	TEXT = "http://ns.nuke24.net/SynthGen2100/P0019/XMLParse/Piece/Text",
	OPEN_TAG = "http://ns.nuke24.net/SynthGen2100/P0019/XMLParse/Piece/OpenTag",
	ATTRIBUTE = "http://ns.nuke24.net/SynthGen2100/P0019/XMLParse/Piece/TagSelfClose",
	CLOSE_TAG = "http://ns.nuke24.net/SynthGen2100/P0019/XMLParse/Piece/CloseTag",
	COMPOUND = "http://ns.nuke24.net/SynthGen2100/P0019/XMLParse/Piece/Compound",
	EOF = "http://ns.nuke24.net/SynthGen2100/P0019/XMLParse/Piece/EOF",
}

interface XMLTagOpen {
	classRef : XMLPieceType.OPEN_TAG,
	tagName : string,
	sourceLocation? : SourceLocation,
}
interface XMLAttribute {
	classRef : XMLPieceType.ATTRIBUTE,
	name : string,
	value: string,
	sourceLocation? : SourceLocation,
}
interface XMLTagClose {
	classRef : XMLPieceType.CLOSE_TAG,
	tagName : string,
	isSelfClose : boolean, // We read <foo />, not <foo></foo>
	sourceLocation? : SourceLocation,
}
interface XMLText {
	classRef : XMLPieceType.TEXT,
	value : string
	sourceLocation? : SourceLocation,
}

interface EOF {
	classRef: XMLPieceType.EOF,
	sourceLocation? : SourceLocation,
}

export const EOF_INSTANCE : EOF = { classRef: XMLPieceType.EOF };

// deno-lint-ignore no-explicit-any
export function isEof(item:any) : item is EOF {
	return typeof(item) == "object" && item.classRef == XMLPieceType.EOF;
}

//// Higher-level XML types (shared with prettyxmlemitter.ts)

export interface XMLElement {
	name: string,
	attributes?: {[name:string]: string|number},
	children?: XMLNode[],

	sourceLocation?: SourceLocation,
}
export type XMLNode = XMLElement|string;

function isXmlElement(e:XMLElement|XMLNode) : e is XMLElement {
	return typeof(e) == 'object';
}


//// Parser

// Types of states the parser can be in.
// Generally named after the char we expect to read next.
enum XMLParseState {
	UNINITIALIZED,
	TEXT,
	TAG, // Just read '<' -- expecting '/' or tag name
	OPEN_TAG_NAME, // Reading open tag name into textBuffer
	CLOSE_TAG_NAME, // Reading close tag name into textBuffer
	TAG_ATTRIBUTES, // Expecting whitespace, attribute name, '>', or '/>'
	TAG_ATTRIBUTE_NAME, // Reading attribute name into textBuffer
	TAG_ATTRIBUTE_EQUAL, // Ready to read '='
	TAG_ATTRIBUTE_OPEN_QUOTE, // Ready to read a double-quote or skip whitespace
	TAG_ATTRIBUTE_VALUE, // Somewhere inside the value, which is going into textBuffer
	TAG_ATTRIBUTE_CLOSE_QUOTE, // Ready to read a double-quote to end an attribute value
	CLOSING_ANGLE, // Expecting '>'
	IGNORING_UNTIL_CLOSING_ANGLE, // Hack to skip <?xml blah blah?> and <!-- blah blah -->
}

type ParseCallback<T> = (value:T|EOF) => void;

export type XMLPiece = XMLTagOpen | XMLAttribute | XMLTagClose | XMLText;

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

/** Object version of SourceLocation, but still immutable */
class SmartSourceLocation {
	protected _filename: string;
	protected _lineNumber: number;
	protected _columnNumber: number;

	constructor(copyFrom:SourceLocation) {
		this._filename = copyFrom.filename;
		this._lineNumber = copyFrom.lineNumber;
		this._columnNumber = copyFrom.columnNumber;
	}

	toSourceLocation() : SourceLocation {
		return {
			filename: this._filename,
			lineNumber: this._lineNumber,
			columnNumber: this._columnNumber,
		}
	}

	toString() : string {
		return this._filename+":"+this._lineNumber+","+this._columnNumber;
	}

	plus(c:number) : SmartSourceLocation {
		return new SmartSourceLocation({
			filename: this._filename,
			lineNumber: this._lineNumber,
			columnNumber: this._columnNumber + c,
		});
	}

	get filename() { return this._filename; }
	get lineNumber() { return this._lineNumber; }
	get columnNumber() { return this._columnNumber; }
}

/** Mutable sourcelocation that updates itself based on input strings */
class SourceLocationTracker extends SmartSourceLocation {
	feed(input : string) {
		let nl;
		let currentOffset = 0;
		nl = input.indexOf("\n", currentOffset);
		while( nl != -1 ) {
			currentOffset = nl+1;
			nl = input.indexOf("\n", currentOffset);
			++this._lineNumber;
			this._columnNumber = 1;
		}
		this._columnNumber += input.length - currentOffset;
	}

	addToColumnNumber(c:number) {
		this._columnNumber += c;
	}
}

function sourceLocationToString(sl:SourceLocation) : string {
	return sl.filename+":"+sl.lineNumber+","+sl.columnNumber;
}
function atSlSuffix(sl:SourceLocation|undefined) : string {
	return sl == undefined ? "" : sourceLocationToString(sl);
}

const SLASH_CHARCODE = "/".charCodeAt(0);
const SPACE_CHARCODE = " ".charCodeAt(0);
const TAB_CHARCODE = "\t".charCodeAt(0);
const CR_CHARCODE = "\r".charCodeAt(0);
const NL_CHARCODE = "\n".charCodeAt(0);
const APOS_CHARCODE = "'".charCodeAt(0);
const QUOTE_CHARCODE = '"'.charCodeAt(0);
const LT_CHARCODE = "<".charCodeAt(0);
const GT_CHARCODE = ">".charCodeAt(0);
const EQUALS_CHARCODE = "=".charCodeAt(0);
const BANG_CHARCODE = "!".charCodeAt(0);
const QUESTION_MARK_CHARCODE = "?".charCodeAt(0);
const NUL_CHARCODE = 0;

function isValidXmlNameCharCode(cc:number) : boolean {
	switch(cc) {
	case NUL_CHARCODE:
	case SPACE_CHARCODE:
	case TAB_CHARCODE:
	case CR_CHARCODE:
	case NL_CHARCODE:
	case SLASH_CHARCODE:
	case QUOTE_CHARCODE:
	case APOS_CHARCODE:
	case LT_CHARCODE:
	case GT_CHARCODE:
	case EQUALS_CHARCODE:
		return false;
	default:
		return true;
	}
}

interface XMLTagStackEntry {
	tagName : string,
	sourceLocation : SourceLocation,
}

function isXmlWhitespaceCharCode(cc:number) : boolean {
	switch( cc ) {
	case SPACE_CHARCODE:
	case TAB_CHARCODE:
	case CR_CHARCODE:
	case NL_CHARCODE:
		return true;
	default:
		return false;
	}
}

function skipXmlWhitespace(input:string, offset:number) : number {
	while( offset < input.length ) {
		switch( input.charCodeAt(offset) ) {
		case SPACE_CHARCODE:
		case TAB_CHARCODE:
		case CR_CHARCODE:
		case NL_CHARCODE:
			++offset;
			break;
		default:
			return offset;
		}
	}
	return offset;
}

export class XMLParser {
	protected state : XMLParseState = XMLParseState.UNINITIALIZED;
	protected textBuffer = ""; // Text, tag/attribute names, attribute values are built here
	protected openTags : XMLTagStackEntry[] = [];
	// Line/column of beginning of text, attribute, or tag:
	protected itemLineNumber = 0;
	protected itemColumnNumber = 0;
	protected attributeName = "";

	/** A mutable sourcelocation object */
	protected sourceLocationTracker : SourceLocationTracker;
	
	constructor(protected pieceCallback:ParseCallback<XMLPiece>, sourceLocation:SourceLocation) {
		this.sourceLocationTracker = new SourceLocationTracker(sourceLocation);
		this.setStateAndMarkItemStart(XMLParseState.TEXT);
	}

	protected get itemSourceLocation() : SourceLocation {
		return {
			filename: this.sourceLocationTracker.filename,
			lineNumber: this.itemLineNumber,
			columnNumber: this.itemColumnNumber,
		};
	}

	protected setStateAndMarkItemStart(state:XMLParseState) {
		this.state = state;
		this.itemLineNumber = this.sourceLocationTracker.lineNumber;
		this.itemColumnNumber = this.sourceLocationTracker.columnNumber;
	}

	protected pushToTagStack(tagName:string, sourceLocation: SourceLocation) {
		this.openTags.push({
			tagName,
			sourceLocation
		});
	}
	protected popFromTagStack(tagName:string|undefined=undefined) : XMLTagStackEntry {
		const lastOpened = this.openTags.pop();
		if( lastOpened == undefined ) {
			throw new Error(`Tag stack underflow at ${sourceLocationToString(this.itemSourceLocation)}`);
		} else if( tagName != undefined && lastOpened.tagName != tagName ) {
			throw new Error(`Close tag '${tagName}' at ${sourceLocationToString(this.itemSourceLocation)} does not match open tag '${lastOpened.tagName}' at ${sourceLocationToString(lastOpened.sourceLocation)}`);
		}
		return lastOpened;
	}
	
	protected takeTakeableXmlText() {
		const lastAmp = this.textBuffer.lastIndexOf('&');
		let takeableTo;
		if( lastAmp != -1 ) {
			const lastSemicolon = this.textBuffer.lastIndexOf(';');
			if( lastSemicolon < lastAmp ) {
				takeableTo = lastAmp;
			} else {
				takeableTo = this.textBuffer.length;
			}
		} else {
			takeableTo = this.textBuffer.length;
		}
		const taken = this.textBuffer.substring(0, takeableTo);
		this.textBuffer = this.textBuffer.substring(takeableTo);
		return taken;
	}

	protected takeTextBuffer() {
		const text = this.textBuffer;
		this.textBuffer = "";
		return text;
	}
	
	protected flushFlushableText() {
		if( this.state != XMLParseState.TEXT ) {
			throw new Error(`flushFlushableText called when XMLParser#state = ${this.state}`);
		}
		if( this.textBuffer.length == 0 ) {
			// Skip it!
			return;
		}
		this.pieceCallback({
			classRef: XMLPieceType.TEXT,
			value: xmlDecodeText(this.takeTakeableXmlText()),
			sourceLocation: {
				filename: this.sourceLocationTracker.filename,
				lineNumber: this.itemLineNumber,
				columnNumber: this.itemColumnNumber,
			}
		});
	}
	
	protected assertTextBufferEmpty(comment?:string) {
		if( this.textBuffer.length > 0 ) {
			throw new Error(`Invalid XML text at ${this.sourceLocationTracker}${comment ? ` (${comment})` : ''}: \"${this.textBuffer}\"`);
		}
	}

	protected adjustSourceLocation(input:string, offset:number) : number {
		this.sourceLocationTracker.feed(input);
		return offset + input.length;
	}
	
	protected bufferTextAndAdjustSourceLocation(text:string, offset:number) : number {
		this.textBuffer += text;
		const newOffset = this.adjustSourceLocation(text, offset);
		return newOffset;
	}

	protected readTagNameIntoBuffer(input:string, offset:number) : number {
		let tagEnd = offset;
		while( tagEnd < input.length && isValidXmlNameCharCode(input.charCodeAt(tagEnd)) ) {
			++tagEnd;
		}
		this.bufferTextAndAdjustSourceLocation(input.substring(offset, tagEnd), offset);
		return tagEnd;
	}

	protected skipWhitespace(input:string, offset:number) : number {
		const whitespaceEnd = skipXmlWhitespace(input, offset);
		return this.adjustSourceLocation(input.substring(offset, whitespaceEnd), offset);
	}
	
	feed(input:string|EOF) {
		if( isEof(input) ) {
			this.assertTextBufferEmpty("end of file");
			if( this.state != XMLParseState.TEXT ) {
				throw new Error("EOF reached while in state "+this.state);
			}
			if( this.openTags.length != 0 ) {
				throw new Error("EOF reached while "+this.openTags.length+" deep in XML tags");
			}
			this.pieceCallback(input);
			return;
		}
		
		let offset = 0;
		while( offset < input.length ) {
			switch( this.state ) {
			case XMLParseState.TEXT:
			{
				const nextAngle = input.indexOf('<', offset);
				if( nextAngle == -1 ) {
					offset = this.bufferTextAndAdjustSourceLocation(input.substring(offset), offset);
					this.flushFlushableText();
					return;
				} else {
					offset = this.bufferTextAndAdjustSourceLocation(input.substring(offset, nextAngle), offset);
					this.flushFlushableText();
					this.assertTextBufferEmpty();
					this.setStateAndMarkItemStart(XMLParseState.TAG);
					offset = this.adjustSourceLocation("<", offset);
				}
				break;
			}
			case XMLParseState.TAG:
				if( input.charCodeAt(offset) == SLASH_CHARCODE ) {
					this.assertTextBufferEmpty("switching to CLOSE_TAG_NAME state");
					this.state = XMLParseState.CLOSE_TAG_NAME;
					offset = this.adjustSourceLocation("/", offset);
					break;
				} else if( input.charCodeAt(offset) == QUESTION_MARK_CHARCODE || input.charCodeAt(offset) == BANG_CHARCODE ) {
					this.state = XMLParseState.IGNORING_UNTIL_CLOSING_ANGLE;
					offset = this.adjustSourceLocation(input.charAt(offset), offset);
					break;
				} else {
					this.assertTextBufferEmpty("switching to OPEN_TAG_NAME state");
					this.state = XMLParseState.OPEN_TAG_NAME;
					break;
				}
			case XMLParseState.OPEN_TAG_NAME:
				offset = this.readTagNameIntoBuffer(input, offset);
				{
					const openTagName = this.takeTextBuffer();
					if( offset < input.length ) {
						this.pushToTagStack(openTagName, this.itemSourceLocation);
						this.pieceCallback({
							classRef: XMLPieceType.OPEN_TAG,
							tagName: openTagName,
							sourceLocation: this.itemSourceLocation
						});
						this.state = XMLParseState.TAG_ATTRIBUTES;
					}
				}
				break;
			case XMLParseState.CLOSE_TAG_NAME:
				offset = this.readTagNameIntoBuffer(input, offset);
				{
					const closeTagName = this.takeTextBuffer();
					if( offset < input.length ) {
						this.pieceCallback({
							classRef: XMLPieceType.CLOSE_TAG,
							tagName: closeTagName,
							isSelfClose: false,
							sourceLocation: this.itemSourceLocation
						});
						this.popFromTagStack(closeTagName);
						this.state = XMLParseState.CLOSING_ANGLE;
					}
				}
				break;
			case XMLParseState.TAG_ATTRIBUTES:
				offset = this.skipWhitespace(input, offset);
				if( offset < input.length ) {
					const cc = input.charCodeAt(offset);
					if( isXmlWhitespaceCharCode(cc) ) {
						throw new Error("TAG_ATTRIBUTES: Failed to skip whitespace!");
					}
					switch( cc ) {
					case SLASH_CHARCODE:
						offset = this.adjustSourceLocation('/', offset);
						{
							const tagInfo = this.popFromTagStack();
							this.pieceCallback({
								classRef: XMLPieceType.CLOSE_TAG,
								tagName: tagInfo.tagName,
								isSelfClose: true,
								sourceLocation: tagInfo.sourceLocation
							})
							this.state = XMLParseState.CLOSING_ANGLE;
						}
						break;
					case GT_CHARCODE:
						this.state = XMLParseState.CLOSING_ANGLE;
						break;
					default:
						this.setStateAndMarkItemStart(XMLParseState.TAG_ATTRIBUTE_NAME);
						break;
					}
				}
				break;
			case XMLParseState.TAG_ATTRIBUTE_NAME:
				offset = this.readTagNameIntoBuffer(input, offset);
				if( offset < input.length ) {
					this.attributeName = this.takeTextBuffer();
					this.state = XMLParseState.TAG_ATTRIBUTE_EQUAL;
				}
				break;
			case XMLParseState.TAG_ATTRIBUTE_EQUAL:
				offset = this.skipWhitespace(input, offset);
				if( offset < input.length ) {
					if( input.charCodeAt(offset) == EQUALS_CHARCODE ) {
						offset = this.adjustSourceLocation("=", offset);
						this.state = XMLParseState.TAG_ATTRIBUTE_OPEN_QUOTE;
					} else {
						throw new Error(`Expected "=" but found "${input.charAt(offset)}" when trying to read attribute value at ${this.sourceLocationTracker}`);
					}
				}
				break;
			case XMLParseState.TAG_ATTRIBUTE_OPEN_QUOTE:
				offset = this.skipWhitespace(input, offset);
				if( offset < input.length ) {
					if( input.charCodeAt(offset) == QUOTE_CHARCODE ) {
						offset = this.adjustSourceLocation("\"", offset);
						this.state = XMLParseState.TAG_ATTRIBUTE_VALUE;
					} else {
						throw new Error(`Expected '\"' but found '${input.charAt(offset)}' when trying to read attribute value at ${this.sourceLocationTracker}`);
					}
				}
				break;
			case XMLParseState.TAG_ATTRIBUTE_VALUE:
				{
					const nextQuote = input.indexOf('"', offset);
					if( nextQuote == -1 ) {
						offset = this.bufferTextAndAdjustSourceLocation(input.substring(offset), offset);
					} else {
						offset = this.bufferTextAndAdjustSourceLocation(input.substring(offset, nextQuote), offset);
						this.state = XMLParseState.TAG_ATTRIBUTE_CLOSE_QUOTE;
					}
				}
				break;
			case XMLParseState.TAG_ATTRIBUTE_CLOSE_QUOTE:
				if( input.charCodeAt(offset) != QUOTE_CHARCODE ) {
					throw new Error(`Expected '\"' but found '${input.charAt(offset)}' when after attribute value at ${this.sourceLocationTracker}`);
				}
				this.pieceCallback({
					classRef: XMLPieceType.ATTRIBUTE,
					name: this.attributeName,
					value: xmlDecodeText(this.takeTextBuffer()),
					sourceLocation: this.itemSourceLocation,
				})
				offset = this.adjustSourceLocation("\"", offset);
				this.state = XMLParseState.TAG_ATTRIBUTES;
				break;
			case XMLParseState.CLOSING_ANGLE:
				offset = this.skipWhitespace(input, offset);
				if( offset < input.length ) {
					if( input.charCodeAt(offset) != GT_CHARCODE ) {
						throw new Error(`Expected '>', but got ${input.charAt(offset)}' at ${this.sourceLocationTracker}`);
					}
				}
				offset = this.adjustSourceLocation(">", offset);
				this.setStateAndMarkItemStart(XMLParseState.TEXT);
				break;
			case XMLParseState.IGNORING_UNTIL_CLOSING_ANGLE:
				{
					// TODO: Actually record and pass through declarations and comments.
					// Write unit tests to verify this!
					const closeAngle = input.indexOf('>', offset);
					if( closeAngle == -1 ) {
						offset = this.adjustSourceLocation(input, offset);
					} else {
						offset = this.adjustSourceLocation(input.substring(offset, closeAngle+1), offset);
						this.setStateAndMarkItemStart(XMLParseState.TEXT);
					}
				}
				break;
			default:
				throw new Error("XMLParser doesn't yet know how to handle state: "+this.state);
			}
		}
	}
}

interface CompoundXMLPiece {
	classRef: XMLPieceType.COMPOUND,
	components: XMLPiece[],
}

/** Parse a self-contained XML source string and return a self-contained XMLPiece */
export function parseXmlPieces(xml:string, sourceLocation:SourceLocation) : XMLPiece[] {
	let eofReached = false;
	const pieces : XMLPiece[] = [];
	const parser = new XMLParser(piece => {
		if( eofReached ) {
			throw new Error("Somehow more pieces found by XMLParser after EOF, which probably indicates a bug");
		}
		if( isEof(piece) ) {
			eofReached = true;
		} else {
			pieces.push(piece);
		}
	}, sourceLocation);
	parser.feed(xml);
	parser.feed(EOF_INSTANCE);
	return pieces;
}

/** @deprecated Use parseXmlPieces, instead */
export const parseXml = parseXmlPieces;

interface ParseXMLNodeOptions {
	trimWhitespace?: boolean,
}

function trimWhitespace(nodes:XMLNode[]) {
	return nodes.filter( m => {
		// TODO: This isn't quite right.
		// trimWhitespace(["a", " ", "b"]) should retain all nodes.
		// Whitespace between non-whitespace text nodes should be kept.
		return typeof(m) == 'object' || /^\s+$/.exec(m) === null
	})
}

const ROOT_ELEMENT_NAME = "--[[XXX-THE-ROOT-XXX]]--";
export function parseXmlNode(xml:string, sourceLocation:SourceLocation, opts?:ParseXMLNodeOptions) : XMLNode {
	// TODO: I suppose it might be nice
	// to extract the core logic of this so that it can be used
	// when reading asynchronously from streams also.
	const shouldTrimWhitespace:boolean = opts?.trimWhitespace == true;
	interface StackNode {
		parent?: StackNode,
		name: string,
		attributes: {[name:string]: string},
		children: XMLNode[],
	}
	let stack:StackNode = {
		name: ROOT_ELEMENT_NAME,
		attributes: {},
		children: [],
	};

	let eofReached = false;
	const parser = new XMLParser(piece => {
		if( eofReached ) {
			throw new Error(`Got EOF after EOF${atSlSuffix(piece.sourceLocation)}`);
		}

		switch( piece.classRef ) {
		case XMLPieceType.TEXT:
			stack.children.push(piece.value);
			break;
		case XMLPieceType.OPEN_TAG:
			stack = {
				parent: stack,
				name: piece.tagName,
				attributes: {},
				children: [],
			};
			break;
		case XMLPieceType.ATTRIBUTE:
			stack.attributes[piece.name] = piece.value;
			break;
		case XMLPieceType.CLOSE_TAG:
			if( stack.name != piece.tagName ) {
				throw new Error(`Expected </${stack.name}> but found </${piece.tagName}>${atSlSuffix(piece.sourceLocation)}`)
			}
			stack.parent!.children.push({
				name: stack.name,
				attributes: stack.attributes,
				children: shouldTrimWhitespace ? trimWhitespace(stack.children) : stack.children,
			});
			stack = stack.parent!;
			break;
		case XMLPieceType.EOF:
			if( stack.name != ROOT_ELEMENT_NAME ) {
				throw new Error(`Expected </${stack.name}> but found EOF${atSlSuffix(piece.sourceLocation)}`)
			}
			eofReached = true;
			break;
		}
	}, sourceLocation);
	parser.feed(xml);
	parser.feed(EOF_INSTANCE);
	if( !eofReached ) {
		throw new Error(`parseXmlNode bug!  eofReached is somehow false after parsing ${sourceLocation.filename}`);
	}
	const rootElements : XMLElement[] = stack.children.filter(isXmlElement);
	// If there are no elements, return the text!
	if( rootElements.length == 0 ) {
		return stack.children.join();
	}
	if( rootElements.length > 1 ) {
		const elementList = rootElements.map( n => `- ${n.name}${atSlSuffix(n.sourceLocation)}` );
		throw new Error(`Multiple XML root nodes found in ${sourceLocation.filename}:\n${elementList.join('\n')}`);
	}
	return rootElements[0];
}


export class XMLEmitter {
	constructor(protected textEmitter:(xml:string)=>unknown) { }

	protected inTag = false;

	closeOutTag() {
		if( this.inTag ) {
			this.textEmitter(">");
			this.inTag = false;
		}
	}

	feed(piece:XMLPiece|CompoundXMLPiece) {
		switch(piece.classRef) {
		case XMLPieceType.TEXT:
			this.closeOutTag();
			this.textEmitter(xmlEncodeText(piece.value));
			break;
		case XMLPieceType.ATTRIBUTE:
			this.textEmitter(` ${piece.name}="${xmlEncodeAttributeValue(piece.value)}"`);
			break;
		case XMLPieceType.OPEN_TAG:
			this.closeOutTag();
			this.textEmitter(`<${piece.tagName}`);
			this.inTag = true;
			break;
		case XMLPieceType.CLOSE_TAG:
			if( this.inTag ) {
				this.inTag = false;
				if( piece.isSelfClose ) {
					this.textEmitter("/>");
					break;
				} else {
					this.textEmitter(">");
				}
			}
			this.textEmitter(`</${piece.tagName}>`);
			break;
		case XMLPieceType.COMPOUND:
			// Don't mess with inTag: they could all be attributes,
			// in which case this is fine!
			for(const component of piece.components) {
				this.feed(component);
			}
			break;
		default:
			throw new Error(`Don't know how to emit XML piece of type '${(<XMLPiece>piece).classRef}'`);
		}
	}
}

/** Encode a piece of XML, calling emitter() for each resulting chunk of source text */
export function encodeXmlPiece<T>(piece:XMLPiece, emitter:(x:string)=>unknown ) : void {
	new XMLEmitter(emitter).feed(piece);
}

export function encodeXmlPieces<T>(pieces:XMLPiece[], emitter:(x:string)=>unknown ) : void {
	const xmlEmitter = new XMLEmitter(emitter);
	for( const piece of pieces ) xmlEmitter.feed(piece);
}
