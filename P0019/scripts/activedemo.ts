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

interface LocalFile {
	path: string
}
interface Resource {
	uri: string
}

interface ResolveOpts {
	// Any info that users should pass to the resolver
	// should go in here
}

type ActiveReturnableTypeName = "Any"|"Blob"|"String"|"File"|"Resource";

type ActiveReturnableType<Name> =
	Name extends "Any" ? any :
	Name extends "Blob" ? Blob :
	Name extends "String" ? string :
	Name extends "File" ? File :
	Name extends "Resource" ? Resource :
	never;

interface ActiveResolver {
	resolve<TypeName extends ActiveReturnableTypeName>(expr:string|Expression, ctx:ResolveOpts, returnType:TypeName) : Promise<ActiveReturnableType<TypeName>>;
}

interface ActiveContext extends ResolveOpts {
	resolver : ActiveResolver
}

/**
 * An error type that should be thrown by an ActiveFunctionImplementation
 * when it cannot handle the arguments, but another implemnentation may be able to.
 */
class UnhandleableByThisImplementation extends Error {
	public get callerShouldTryAnotherImplementation() : boolean { return true; }
	constructor(message?:string) {
		super(message);
	}
}

function errorIndicatesAnotherImplementationShouldBeTried(e:Error) : boolean {
	return (e as any).callerShouldTryAnotherImplementation === true;
}

type ActiveFunctionImplementation = (args:NamedValueExpression[], ctx:ActiveContext) => Promise<any>;

class AnActiveResolver implements ActiveResolver {
	/**
	 * List of implementations for each function name.
	 * Most specific should go first, as those will be tried first.
	 */
	protected functionImplementations : {[functionRef:string]: ActiveFunctionImplementation[]} = {};

	public prependFunctionImplementation(functionRef:string, impl:ActiveFunctionImplementation) : void {
		if( this.functionImplementations[functionRef] === undefined ) {
			this.functionImplementations[functionRef] = [];
		}
		this.functionImplementations[functionRef].unshift(impl);
	}

	protected canonicalizeArgumentList(argumentExpressions:NamedValueExpression[]) : NamedValueExpression[] {
		return argumentExpressions.sort( (e1,e2) => {
			return e1.name < e2.name ? -1 : e1.name > e2.name ? +1 : 0;
		});
	}

	protected valueToCanonicalExpression(value:any) : Promise<Expression> {
		if( typeof(value) === 'string' ) {
			return Promise.resolve({
				classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
				literalValue: value,
			});
		} else {
			return Promise.reject(new Error("Canonicalization of "+typeof(value)+" not yet implemented"));
		}
	}

	protected async applyFunction(functionRef:string, argumentExpressions:NamedValueExpression[]) : Promise<any> {
		const possibleImplementations = this.functionImplementations[functionRef];
		const messages : string[] = [];
		if( possibleImplementations != undefined ) for( const impl of possibleImplementations ) {
			try {
				return await impl(argumentExpressions, {
					resolver: this
				});
			} catch( e ) {
				if( errorIndicatesAnotherImplementationShouldBeTried(e) ) {
					messages.push(e.message);
					continue;
				} else {
					throw e;
				}
			}
		}
		const message = possibleImplementations.length == 0 ?
			`Unknown function ${functionRef}` :
			`No implementation of ${functionRef} was suitable` +
			(messages.length > 0 ? ": " + messages.map(m => `- ${m}`).join('\n') : "");

		return Promise.reject(new UnhandleableByThisImplementation(message));
	}

	protected async eval(expression:Expression) : Promise<any> {
		switch( expression.classRef ) {
		case "http://ns.nuke24.net/TOGVM/Expression/LiteralString":
			return Promise.resolve(expression.literalValue);
		case "http://ns.nuke24.net/TOGVM/Expression/Variable":
			return Promise.reject(new Error(`Don't know how to resolve '${expression.variableName}'`));
		case "http://ns.nuke24.net/TOGVM/Expression/FunctionApplication":
			{
				const canonicalizedArguments1 : NamedValueExpression[] = await Promise.all(expression.argumentExpressions.map( async ae => {
					const argumentValue = await this.eval(ae.valueExpression)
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

	protected convert<TypeName extends ActiveReturnableTypeName>(value:any, desiredType:TypeName) : Promise<ActiveReturnableType<TypeName>> {
		switch( desiredType ) {
		case "Any":
			return Promise.resolve(value);
		case "String":
			if( typeof(value) == "string" ) {
				return Promise.resolve(value) as Promise<ActiveReturnableType<TypeName>>;
			}
			break;
		}
		throw new Error("convert not yet implem,ented");
	}

	public resolve<TypeName extends ActiveReturnableTypeName>(expr:string|Expression, _opts:ResolveOpts, desiredType:ActiveReturnableTypeName) : Promise<ActiveReturnableType<TypeName>> {
		if( typeof(expr) == "string" ) expr = parseUri(expr);
		return this.eval(expr).then( v => this.convert(v, desiredType));
	}

	public makeContext(opts:ResolveOpts={}) : ActiveContext {
		return {
			resolver: this,
			...opts
		}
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

Deno.test("resolve trivial string", async () => {
	const resolver = new AnActiveResolver();
	assertEquals(await resolver.resolve("data:,Hello,%20world!", {}, "String"), "Hello, world!");
});

Deno.test("resolve concat string", async () => {
	const resolver = new AnActiveResolver();
	resolver.prependFunctionImplementation("xxx:Concat", async (args:NamedValueExpression[], ctx:ActiveContext) : Promise<any> => {
		const results : string[] = [];
		for( const a of args ) {
			if( a.name == "item" ) {
				results.push(await ctx.resolver.resolve(a.valueExpression, {}, "String"));
			}
		}
		return results.join("");
	});
	assertEquals(await resolver.resolve("active:xxx:Concat+item@data:,Hello,%20+item@data:,world!", {}, "String"), "Hello, world!");
});
