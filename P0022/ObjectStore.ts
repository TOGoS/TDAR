export type ObjectInfo<T, TID> = {
	id: TID;
	serializedValue: Uint8Array,
	value: T;
};

export interface ObjectStore<T, TID> {
	fetch(id:TID) : Promise<T>;
	/** Get the identified thing, if immediately available.  Otherwise returns undefined. */
	get?(id:TID) : T|undefined;
	store(item:T) : Promise<TID>;
	/** Just like store, but returns ID immediately instead of returning a promise */
	add?(item:T) : TID;
	/** Just like store, but return ObjectInfo instead of just the ID */
	storeReturningInfo(item:T) : Promise<ObjectInfo<T,TID>>;
	addReturningInfo?(item:T) : TID;
}

export default ObjectStore;
