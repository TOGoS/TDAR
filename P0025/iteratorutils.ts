export function toAsyncIterable<T>(iterable:Iterable<T>) : AsyncIterable<T> {
	return {
		[Symbol.asyncIterator]() {
			const iterator = iterable[Symbol.iterator]();
			return {
				next: () => Promise.resolve(iterator.next())
			}
		}
	}
}

export function promiseIterableToAsyncIterable<T>(iterable:Iterable<Promise<T>>) : AsyncIterable<T> {
	return {
		[Symbol.asyncIterator]() : AsyncIterator<T> {
			const iterator = iterable[Symbol.iterator]();
			return {
				next: async () => {
					const wrapped = iterator.next();
					return Promise.resolve({
						value: await wrapped.value,
						done: wrapped.done,
					});
				}
			}
		}
	}
}

export function repeatAsyncIterable<T>(iterable:AsyncIterable<T>, times:number) : AsyncIterable<T> {
	return {
		async *[Symbol.asyncIterator]() {
			let counter = times;
			while( counter > 0 ) {
				for await( const item of iterable ) yield item;
				--counter;
			}
		}
	}
}
