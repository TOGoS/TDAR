export interface DOMEventLike<TypeName> {
	readonly type: TypeName;
}

export const THE_CHANGE_EVENT : DOMEventLike<"change"> = {
	type: "change"
};

export type ChangeCallback = (evt:DOMEventLike<"change">)=>void;

export interface ChangeListenable {
	addEventListener(eventName:"change", listener:ChangeCallback) : void;
}

/**
 * A slot for a value that may change.
 * Designed for compatibility with HTMLInputElement, etc.
 */
export interface Variable<T> {
	readonly value : T;
   /** Add listeners that are called when the value changes 'from the inside' */
	addEventListener?(eventName:"change", listener:ChangeCallback) : void;
}
export interface UpdatableVariable<T> extends Variable<T> {
   /**
    * Force the value to be a different value 'from the inside',
	 * triggering any change listeners.
    */
	update(v:T) : void;
}
export interface SettableVariable<T> extends Variable<T> {
   /**
    * Writing to this using variable.value = ...
	 * force the value to be a different value 'from the outside';
    * this bypasses change listeners, since it is assumed that the code forcing the change
    * will know what else needs to be updated.
    */
	value : T;
}


export default Variable;
