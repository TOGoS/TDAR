export default class LazyPromise<T> implements PromiseLike<T> {
	constructor(protected generator:(resolve:(value:T)=>void, reject:(error:unknown)=>void)=>void) {}

	protected prom : Promise<T> | undefined;

	then<TResult1 = T, TResult2 = never>(
		onfulfilled?: ((value: T) => TResult1 | PromiseLike<TResult1>) | undefined | null,
		// deno-lint-ignore no-explicit-any
		onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | undefined | null
	): PromiseLike<TResult1 | TResult2> {
		if( this.prom == undefined ) {
			this.prom = new Promise(this.generator);
		}
		return this.prom.then(onfulfilled, onrejected);
	}
}
