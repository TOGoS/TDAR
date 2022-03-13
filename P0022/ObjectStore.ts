import StoredObjectInfo from './StoredObjectInfo.ts';

export interface Fetcher<T, TID> {
	fetch(id:TID) : Promise<T>;
}

export interface ObjectStore<T, TID> extends Fetcher<T,TID> {
	fetchInfo(id:TID) : Promise<StoredObjectInfo<T,TID>>;
	/** Get the identified thing, if immediately available.  Otherwise returns undefined. */
	get?(id:TID) : T|undefined;
	store(item:T) : Promise<TID>;
	/** Just like store, but returns ID immediately instead of returning a promise */
	add?(item:T) : TID;
	/** Just like store, but return ObjectInfo instead of just the ID */
	storeReturningInfo(item:T) : Promise<StoredObjectInfo<T,TID>>;
	addReturningInfo?(item:T) : TID;
}

export default ObjectStore;
