// deno-lint-ignore-file no-inferrable-types

// LMAO, this duplicates some of the functionality of
// XMLEmitter in xmlrdf.ts!
// That is a danger when trying to have modules be entirely self-contained.
// This has a slightly different purpose, though,
// which is to provide an easy-to-use interface (don't need to construct XMLPieces)
// for generating XML.

type StringEmitter = (s:string)=>unknown;

function xmlEscapeText(text:string) {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;");
}

function xmlEscapeAttr(text:string) {
	return text
		.replace(/&/g, "&amp;")
		.replace(/</g, "&lt;")
		.replace(/>/g, "&gt;")
		.replace(/"/g, "&quot;")
		.replace(/'/g, "&#039;");
}

export interface PrettyXMLEmitterOptions {
	pretty?: boolean
}

export default class PrettyXMLEmitter {
	indentLevel : number = 0;
	prettificationEnabled : boolean = true;
	lastCharCodeEmitted : number = -1;
	state : "post-open"|"post-item"|"pre-item" = "pre-item";

   constructor(protected emitter:StringEmitter, options:PrettyXMLEmitterOptions={}) {
		this.prettificationEnabled = !!options.pretty;
	}

	emit(s:string) {
		if( s.length > 0 ) {
			this.lastCharCodeEmitted = s.charCodeAt(s.length-1);
			this.emitter(s);
		}
	}
	
	emitIndent() {
		for( let i=0; i<this.indentLevel; ++i ) {
			this.emit("\t");
		}
	}
	preItem() {
		if( this.state != "pre-item" ) {
			this.emit("\n");
			this.emitIndent();
			this.state = "pre-item";
		}
	}
	
	openElement(name:string, attrs:{[k:string]: string|number}={}, close:boolean=false) {
		if( this.prettificationEnabled && this.state != "pre-item" ) {
			this.preItem();
		}
		this.emit("<"+name);
		const sortedKeys = [];
		for( const k in attrs ) { sortedKeys.push(k); }
		sortedKeys.sort();
		for( const i in sortedKeys ) {
			const k = sortedKeys[i];
			const v = attrs[k];
			this.emit(" "+k+"=\""+xmlEscapeAttr(""+v)+"\"");
		}
		if( close ) {
			this.emit("/>");
			this.state = "post-item";
		} else {
			this.emit(">");
			this.state = "post-open";
			++this.indentLevel;
		}
	}
	closeElement(name:string) {
		--this.indentLevel;
		if( this.prettificationEnabled && this.state != "post-open" ) {
			this.preItem();
		}
		this.emit("</"+name+">");
		this.state = "post-item";
	}
	
	text(t:string, compact:boolean=false) {
		if( this.prettificationEnabled && !compact ) {
			this.preItem();
		}
		this.emit(xmlEscapeText(t));
	}
	
	endFile() {
		if( !this.prettificationEnabled ) return;
		if( this.lastCharCodeEmitted == 10 ) return;
		if( this.lastCharCodeEmitted == -1 ) return;
		this.emit("\n");
	}
}
