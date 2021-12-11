// deno-lint-ignore-file no-explicit-any
interface Variable {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/Variable",
	variableName: string,
}

interface NamedValueExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
	name: string,
	valueExpression: Expression,
}

interface LiteralStringExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
	literalValue: string,
}

// Active URIs actually encode TOGVM expressions!
interface FunctionApplication {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
	functionRef: string,
	// TOGVM-Spec allows any expression, but for simplicity let's
	// assume they're all named
	argumentExpressions: NamedValueExpression[]
}

type Expression = Variable|FunctionApplication|LiteralStringExpression;

const activeUriRegex = /^active:([^\+]+)(?:\+(.*))?$/;
const activeArgRegex = /^([^\+@]+)@([^\+]*)$/;
const dataUriRegex = /^data:([^,]*),(.*)$/;

function parseUri(uri:string) : Expression {
	let m : RegExpExecArray|null;
	if( (m = activeUriRegex.exec(uri)) !== null) {
		const functionRef = decodeURIComponent(m[1]);
		const argumentExpressions : NamedValueExpression[] = [];
		if( m[2] !== undefined ) for( const argKv of m[2].split(/\+/) ) {
			if( (m = activeArgRegex.exec(argKv)) ) {
				argumentExpressions.push({
					classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
					name: decodeURIComponent(m[1]),
					valueExpression: parseUri(decodeURIComponent(m[2]))
				});
			} else {
				throw new Error(`Badly formeed argument in active URI: '${argKv}' (full URI: '${uri}')`);
			}
		}
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
			functionRef,
			argumentExpressions
		}
	} else if( (m = dataUriRegex.exec(uri)) !== null ) {
		if( /;base64/.exec(m[1]) ) {
			throw new Error("base64 data URIs not yet supported");
		}
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
			literalValue: decodeURIComponent(m[2]),
		}
	} else {
		return {
			classRef: "http://ns.nuke24.net/TOGVM/Expression/Variable",
			variableName: uri
		}
	}
}

class ActiveResolver {
	canonicalizeArgumentList(argumentExpressions:NamedValueExpression[]) : NamedValueExpression[] {
		return argumentExpressions.sort( (e1,e2) => {
			return e1.name < e2.name ? -1 : e1.name > e2.name ? +1 : 0;
		});
	}

	valueToCanonicalExpression(value:any) : Promise<Expression> {
		if( typeof(value) === 'string' ) {
			return Promise.resolve({
				classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
				literalValue: value,
			});
		} else {
			return Promise.reject(new Error("Canonicalization of "+typeof(value)+" not yet implemented"));
		}
	}

	async applyFunction(functionRef:string, argumentExpressions:NamedValueExpression[]) : Promise<any> {
		return Promise.resolve("Ho ho ho"); // i.e. not yet implemented
	}

	async evalExpression(expression:Expression) : Promise<any> {
		switch( expression.classRef ) {
		case "http://ns.nuke24.net/TOGVM/Expression/LiteralString":
			return Promise.resolve(expression.literalValue);
		case "http://ns.nuke24.net/TOGVM/Expression/Variable":
			return Promise.reject(new Error(`Don't know how to resolve '${expression.variableName}'`));
		case "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication":
			{
				const canonicalizedArguments1 : NamedValueExpression[] = await Promise.all(expression.argumentExpressions.map( async ae => {
					const argumentValue = await this.evalExpression(ae.valueExpression)
					const canonicalizedValueExpression = await this.valueToCanonicalExpression(argumentValue);
					return {
						classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
						name: ae.name,
						valueExpression: canonicalizedValueExpression
					} as NamedValueExpression;
				}));
				const canonicalizedArguments2 = this.canonicalizeArgumentList(canonicalizedArguments1);
				// At this point we could stringify the expression and use it to look up a cached result
				return this.applyFunction(expression.functionRef, canonicalizedArguments2);
			}
		}
	}

	eval(uri:string) : Promise<any> {
		return this.evalExpression(parseUri(uri));
	}
}



//// Tests

import { assertEquals } from "https://deno.land/std@0.117.0/testing/asserts.ts";

Deno.test("parse active URI with no arguments", () => {
	assertEquals({
		classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
		functionRef: "http://example.com/Function/Foo",
		argumentExpressions: []
	} as Expression, parseUri("active:http://example.com/Function/Foo"));
});

Deno.test("parse active URI with one argument", () => {
	assertEquals({
		classRef: "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication",
		functionRef: "http://example.com/Function/Foo",
		argumentExpressions: [
			{
				classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
				name: "xyz",
				valueExpression: {
					classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
					literalValue: "Hello, world!"
				}
			}
		]
	} as Expression, parseUri("active:http://example.com/Function/Foo+xyz@data:,Hello,%20world!"));
});
