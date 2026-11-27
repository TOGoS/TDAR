export interface KeyValueStore<K,V> {
	get(k:K) : V|undefined;
	set(k:K, v:V) : void;
}

export interface AsyncKeyValueStore<K,V> {
	getAsync(k:K) : Promise<V|undefined>;
	setAsync(k:K, v:V) : Promise<void>;
}

export function isKeyValueStore<K,V>(o:unknown) : o is KeyValueStore<K,V> {
	if( typeof(o) != 'object' ) return false;
	const a = o as KeyValueStore<unknown,unknown>;
	return typeof(a.get) == 'function' && typeof(a.set) == 'function';
}

export function isAsyncKeyValueStore<K,V>(o:unknown) : o is AsyncKeyValueStore<K,V> {
	if( typeof(o) != 'object' ) return false;
	const a = o as AsyncKeyValueStore<unknown,unknown>;
	return typeof(a.getAsync) == 'function' && typeof(a.setAsync) == 'function';
}

export class MapKeyValueStore<K,V>
implements KeyValueStore<K,V>, AsyncKeyValueStore<K,V>
{
	public constructor(protected map:KeyValueStore<K,V>) {}

	public get(k:K) {
		return this.map.get(k);
	}
	public set(k:K, v:V) {
		this.map.set(k, v);
	}
	public getAsync(k:K) {
		return Promise.resolve(this.map.get(k) ?? undefined);
	}
	public setAsync(k:K, v:V) {
		this.map.set(k, v);
		return Promise.resolve();
	}
}

export class StorageKeyValueStore
implements KeyValueStore<string,string>, AsyncKeyValueStore<string,string>
{
	public constructor(protected storage:Storage) {}

	public get(k:string) {
		return this.storage.getItem(k) ?? undefined;
	}
	public set(k:string, v:string) {
		this.storage.setItem(k, v);
	}
	public getAsync(k:string) {
		return Promise.resolve(this.storage.getItem(k) ?? undefined);
	}
	public setAsync(k:string, v:string) {
		this.storage.setItem(k, v);
		return Promise.resolve();
	}
}

export function asyncKeyValueStoreFrom<K,V>(t:KeyValueStore<K,V>|AsyncKeyValueStore<K,V>) : AsyncKeyValueStore<K,V>;
export function asyncKeyValueStoreFrom(t:KeyValueStore<string,string>|AsyncKeyValueStore<string,string>|Storage) : AsyncKeyValueStore<string,string>;

export function asyncKeyValueStoreFrom<K,V>(t:KeyValueStore<K,V>|AsyncKeyValueStore<K,V>|Storage) : AsyncKeyValueStore<K,V> {
	if( isAsyncKeyValueStore<K,V>(t) ) return t;
	if( isKeyValueStore<K,V>(t) ) {
		return new MapKeyValueStore<K,V>(t);
	}
	// Must assume K,V are both string!
	if( typeof(t) == 'object' && typeof(t.getItem) == 'function' && typeof(t.setItem) == 'function' ) {
		return new StorageKeyValueStore(t) as unknown as AsyncKeyValueStore<K,V>;
	}
	throw new Error(`Don't know how to turn ${t} into AsyncKeyValueStore`);
}
