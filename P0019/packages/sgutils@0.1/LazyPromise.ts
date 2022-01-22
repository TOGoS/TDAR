function ignoreAAndReturnB<T,V,U extends Promise<V>>(value:T|Promise<T>, u:U) : Promise<V> {
	if( typeof value == 'object' && typeof (value as PromiseLike<T>).then == 'function' ) {
		return (value as Promise<T>).then(() => u);
	} else {
		return u;
	}
}

export default class LazyPromise<T> implements Promise<T> {
	constructor(protected generator:(resolve:(value:T|PromiseLike<T>)=>void, reject:(error:unknown)=>void)=>void) {}

	#prom : Promise<T>|undefined;

	get [Symbol.toStringTag]() : string {
		return "LazyPromise";
	}

	protected get prom() : Promise<T> {
		if( this.#prom == undefined ) {
			this.#prom = new Promise(this.generator);
		}
		return this.#prom;
	}

	then<TResult1 = T, TResult2 = never>(
		onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null,
		// deno-lint-ignore no-explicit-any
		onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null
	): Promise<TResult1 | TResult2> {
		return this.prom.then(onfulfilled, onrejected);
	}

	// deno-lint-ignore no-explicit-any
	catch<T>(cb: ((err:any) => T|Promise<T>)|null|undefined ) {
		return this.prom.catch(cb);
	}
	
	finally(onFinally?: (() => void|Promise<void>) | undefined | null): Promise<T> {
		return this.prom.finally(onFinally);
	}

	lazyThen<TResult1 = T, TResult2 = never>(
		onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null,
		// deno-lint-ignore no-explicit-any
		onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null		
	) {
		return new LazyPromise((resolve) => {
			resolve(this.then(onfulfilled, onrejected));
		});
	}

	lazyCatch<V>(cb: (v:T)=>V|Promise<V>) {
		return new LazyPromise((resolve) => {
			resolve(this.catch(cb));
		});
	}

	lazyFinally(onFinally: (() => void|Promise<void>) | undefined | null) {
		return new LazyPromise((resolve) => {
			resolve(this.finally(onFinally));
		})
	}
}
