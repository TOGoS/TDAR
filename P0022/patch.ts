// Note: I decided that it is good to separate data from metadata!
// by which I mean: a JavaScript object is not a collection.
// { foo: "bar", baz: "quux" } never means a map.
// A JavaScript object might *describe* a map!
// This allows us to always assume that a JavaScript object is a description
// of an object, and use the information in the object to determine what it describes.
// Probably based on a "classRef" or "@type" (the JSON-LD equivalent of "classRef") attribute,
// or based on the context (if we're expecting a vector and get {x: 1, y: 2}, we treat it as a vector).
// Possible special case for arrays, since they have a different prototype and therefore
// are distinguishable even when deserialized.
//
// Anyway, 'patch update' just applies a patch to an object in a very simple way.
// Anything 'undefined' can be deleted.

/** To make TS compiler happy */
function isRobject(v:unknown) : v is Record<string,unknown> {
	return typeof v == 'object';
}

export function patch<S,U extends S>(state:S, update:U) : S {
	if( isRobject(state) && isRobject(update) ) {
		let anyUpdate = false;
		for( const _k in update ) {
			anyUpdate = true;
			break;
		}
		if( !anyUpdate ) return state;

		const copy = Object.create(null);
		for( const k in state ) copy[k] = state[k];
		for( const k in update ) {
			const v = patch(state[k], update[k]);
			if( v == undefined ) {
				delete copy[k];
			} else {
				copy[k] = v;
			}
		}
		return copy;
	} else {
		// Can't merge!  Replace, instead.
		return update;
	}
}
