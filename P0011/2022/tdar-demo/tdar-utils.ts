import { Expression, NamedValueExpression, FunctionApplication, filePathToExpression } from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

export { CONCAT } from 'SGP0019PACKAGES/tdar@0.1/basicfunctions.ts';

type ArgValueExpressionish = Expression|string|number;
export function exp(v:ArgValueExpressionish) : Expression {
	if( typeof(v) == 'number' ) {
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralNumber",
			literalValue: v
		}
	} else if( typeof(v) == 'string' ) {
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
			literalValue: v
		}
	} else {
		return v;
	}
}
export function arg(name:string, value:number|string|Expression) : NamedValueExpression {
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
		name,
		valueExpression: exp(value)
	};
}
export function fileArg(path:string) {
	return arg("files/"+path, filePathToExpression(path));
}
export function funcall(functionRef:string, ...argLists:(NamedValueExpression[]|Record<string,ArgValueExpressionish>)[]) : FunctionApplication {
	const argumentExpressions:NamedValueExpression[] = [];
	for( const args of argLists ) {
		if( Array.isArray(args) ) {
			for( const arg of args ) {
				argumentExpressions.push(arg);
			}
		} else {
			for( const k in args ) {
				argumentExpressions.push(arg(
					k, args[k],
				));
			}
		}
	}
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
		functionRef,
		argumentExpressions
	}
}

