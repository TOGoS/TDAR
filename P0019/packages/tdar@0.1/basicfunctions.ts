import BlobLike1, { join as joinBlobs } from 'SGP0019PACKAGES/tdtypes@0.1/BlobLike1.ts';
import {
	NamedValueExpression,
	literalValueExpression,
} from './expressions.ts';
import {
	ActiveContext,
	ActiveFunctionImplementation,
	ActiveFunctionWithImplementation,
} from './activeresolver.ts';

const CONCAT_FUNCREF = "http://ns.nuke24.net/TOGVM/Functions/Concatenate";
const CONCAT_AFUNC : ActiveFunctionImplementation = async (args:NamedValueExpression[], ctx:ActiveContext) => {
	const results : BlobLike1[] = [];
	for( const a of args ) {
		if( a.name == "item" ) {
			results.push(await ctx.resolver.getBlob(await ctx.resolver.resolve(a.valueExpression)));
		} else {
			throw new Error(`Non-'item' argument given to concat: ${a.name}`);
		}
	}
	return literalValueExpression(joinBlobs(results));
};
export const CONCAT : ActiveFunctionWithImplementation = {
	functionRef: CONCAT_FUNCREF,
	implementation: CONCAT_AFUNC,
}

export const BASIC_FUNCTIONS = [
	CONCAT
];
