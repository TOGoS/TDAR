// deno-lint-ignore-file no-inferrable-types

// LMAO, this duplicates some of the functionality of
// XMLEmitter in xmlrdf.ts!
// That is a danger when trying to have modules be entirely self-contained.
// This has a slightly different purpose, though,
// which is to provide an easy-to-use interface (don't need to construct XMLPieces)
// for generating XML.

type StringEmitter = (this:void, s:string) => Promise<void>|void;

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

export interface XMLElement {
	name: string,
	attributes?: {[name:string]: string|number},
	children?: XMLNode[]
}
export type XMLNode = XMLElement|string;

const RESOLVED_PROMISE = Promise.resolve();

function childrenAreCompact(items:XMLNode[]) : items is string[] {
	return items.length == 1 && typeof(items[0]) == 'string' && items[0].match(/\n/) == null;
}

/**
 * XML Emitter that will send XML text to a provided emitter,
 * which may be 'synchronous' (return void/undefined) or 'asynchronous' (return a Promise<void>).
 */
export class PrettyXMLEmitter {
	indentLevel : number = 0;
	prettificationEnabled : boolean = true;
	lastCharCodeEmitted : number = -1;
	state : "post-open"|"post-item"|"pre-item" = "pre-item";
	#emitResult : Promise<void>|undefined;
	#emit2 : (s:string) => void;
	
	constructor(protected emitter:StringEmitter, options:PrettyXMLEmitterOptions={}) {
		this.prettificationEnabled = !!options.pretty;
		this.#emitResult = emitter("") as Promise<void>|undefined;
		this.#emit2 = this.#emitResult ? this.#emit2Async : emitter;
	}
	
	#emit2Async(s:string) {
		this.#emitResult = this.#emitResult!.then(() => this.emitter(s));
	}

	#emit(s:string) {
		if( s.length > 0 ) {
			this.lastCharCodeEmitted = s.charCodeAt(s.length-1);
			this.#emit2(s);
		}
	}
	
	emitIndent() : Promise<void> {
		for( let i=0; i<this.indentLevel; ++i ) {
			this.#emit("\t");
		}
		return this.#emitResult ?? RESOLVED_PROMISE;
	}
	preItem() : Promise<void> {
		if( this.state != "pre-item" ) {
			this.#emit("\n");
			this.emitIndent();
			this.state = "pre-item";
		}
		return this.#emitResult ?? RESOLVED_PROMISE;
	}
	
	openElement(name:string, attrs:{[k:string]: string|number}={}, close:boolean=false) : Promise<void> {
		if( this.prettificationEnabled && this.state != "pre-item" ) {
			this.preItem();
		}
		this.#emit("<"+name);
		const sortedKeys = [];
		for( const k in attrs ) { sortedKeys.push(k); }
		sortedKeys.sort();
		for( const i in sortedKeys ) {
			const k = sortedKeys[i];
			const v = attrs[k];
			this.#emit(" "+k+"=\""+xmlEscapeAttr(""+v)+"\"");
		}
		if( close ) {
			this.#emit("/>");
			this.state = "post-item";
		} else {
			this.#emit(">");
			this.state = "post-open";
			++this.indentLevel;
		}
		return this.#emitResult ?? RESOLVED_PROMISE;
	}
	closeElement(name:string) : Promise<void> {
		--this.indentLevel;
		if( this.prettificationEnabled && this.state != "post-open" ) {
			this.preItem();
		}
		this.#emit("</"+name+">");
		this.state = "post-item";
		return this.#emitResult ?? RESOLVED_PROMISE;
	}
	
	text(t:string, compact:boolean=false) : Promise<void> {
		if( this.prettificationEnabled && !compact ) {
			this.preItem();
		}
		this.#emit(xmlEscapeText(t));
		return this.#emitResult ?? RESOLVED_PROMISE;
	}
	
	endFile() : Promise<void> {
		if( !this.prettificationEnabled ) return this.#emitResult ?? RESOLVED_PROMISE;
		if( this.lastCharCodeEmitted == 10 ) return this.#emitResult ?? RESOLVED_PROMISE;
		if( this.lastCharCodeEmitted == -1 ) return this.#emitResult ?? RESOLVED_PROMISE;
		this.#emit("\n");
		return this.#emitResult ?? RESOLVED_PROMISE;
	}

	#emitItemImmediately(item:XMLNode) : void {
		if( typeof(item) == 'string' ) {
			this.text(item);
		} else {
			if( item.children !== undefined && item.children.length > 0 ) {
				this.openElement(item.name, item.attributes);
				for( const child of item.children ) {
					// TODO: compact text logic
					this.#emitItemImmediately(child);
				}
				this.closeElement(item.name);
			} else {
				this.openElement(item.name, item.attributes, true);
			}
		}
	}

	/**
	 * the only method in here that actually waits for emit-returned promises to resolve
	 * before emitting more stuff.  i.e. state changes won't happen immediately,
	 * which means this method, unlike all the others, is not 'thread safe'.
	 */
	async #emitItemAsync(item:XMLNode) : Promise<void> {
		if( typeof(item) == 'string' ) {
			await this.text(item);
		} else {
			if( item.children !== undefined && item.children.length > 0 ) {
				await this.openElement(item.name, item.attributes);
				if( childrenAreCompact(item.children) ) {
					for( const child of item.children ) {
						await this.text(child, true);
					}
				} else {
					for( const child of item.children ) {
						await this.#emitItemAsync(child);
					}
				}
				await this.closeElement(item.name);
			} else {
				await this.openElement(item.name, item.attributes, true);
			}
		}
	}
	
	emit(item:XMLNode) : Promise<void> {
		if( this.#emitResult ) {
			// Enqueue all the stuff after any queued emissions
			return this.#emitResult.then(() => this.#emitItemAsync(item));
		} else {
			this.#emitItemImmediately(item);
			return this.#emitResult ?? RESOLVED_PROMISE;
		}
	}
}

export default PrettyXMLEmitter;
