import { BuildContext, BuildRule } from './Builder.ts';
import Logger from './Logger.ts';
import { BATIK_RASTERIZE_FUNCREF } from 'SGP0019PACKAGES/sgutils@0.1/tdarx/batik.ts';
import { Expression, NamedValueExpression, FunctionApplication, filePathToExpression } from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';
import { RectangleSize } from './panels.ts';

import { createDemoResolverFromEnv } from 'SGP0019PACKAGES/sgutils@0.1/activetool.ts';
import { ActiveResolver } from 'SGP0019PACKAGES/tdar@0.1/activeresolver.ts';

let resolverPromise : Promise<ActiveResolver> | undefined;
function getActiveResolver( opts:{logger?:Logger}={} ) : Promise<ActiveResolver> {
	return resolverPromise ??= createDemoResolverFromEnv(Deno.env, {
		logger: opts.logger
	});
}


export const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");
export type FilePath      = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/FilePath"};
export type Slug          = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/Slug"};

type ArgValueExpressionish = Expression|string|number;
function exp(v:ArgValueExpressionish) : Expression {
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
function arg(name:string, value:number|string|Expression) : NamedValueExpression {
	return {
		classRef: "http://ns.nuke24.net/TOGVM/Expression/NamedValue",
		name,
		valueExpression: exp(value)
	};
}
function fileArg(path:string) {
	return arg("files/"+path, filePathToExpression(path));
}
function funcall(functionRef:string, ...argLists:(NamedValueExpression[]|Record<string,ArgValueExpressionish>)[]) : FunctionApplication {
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

function* scanXmlForRefs(xml:string) : Generator<string> {
	const regex = /(?:src|href)="([^"#]+)(?:#[^"]*)?"/g;
	for( const m of xml.matchAll(regex)) {
		yield m[1];
	}
}

function isRelativeFilePath(ref:string) {
	if( ref.startsWith("/") ) return false; // Absolute file path!
	if( /^[A-Za-z0-9]+:/.exec(ref) ) return false; // URI (or Windows absolute path)!
	return true;
}

/** Remove '.' and 'X/..' components of a path */
function normalizePath(path:FilePath) : FilePath {
	const components = path.split('/');
	const current = [];
	for( const c of components ) {
		if( c == '.' ) {
			// No-op!!
		} else if( c == '..' && current.length > 0 ) {
			current.pop();
		} else {
			current.push(c);
		}
		//console.log(current);
	}
	return current.join('/');
}

function resolveRelativePath(base:FilePath, relative:FilePath) : FilePath {
	base = base.replaceAll('\\','/');
	relative = relative.replaceAll('\\','/');
	if( !isRelativeFilePath(relative) ) return relative;

	const lastBaseSlash = base.lastIndexOf('/');
	if( lastBaseSlash == -1 ) return relative; // Relative to nothing!

	return normalizePath(base.substring(0, lastBaseSlash+1) + relative);
}

import { assertEquals } from "https://deno.land/std@0.119.0/testing/asserts.ts";

Deno.test("relative paths", () => {
	// Easy ones
	assertEquals(resolveRelativePath("./", "foo/bar"), "foo/bar");
	assertEquals(resolveRelativePath("", "foo/bar"), "foo/bar");

	// With a file in the base
	assertEquals(resolveRelativePath("images/foo.svg", "bar.png"), "images/bar.png");

	// Absolutes
	assertEquals(resolveRelativePath("./", "/foo/bar"), "/foo/bar");
	assertEquals(resolveRelativePath("./whatever", "/foo/bar"), "/foo/bar");
	assertEquals(resolveRelativePath("./whatever", "C:\\foo\\bar"), "C:/foo/bar");

	// With ..s
	assertEquals(resolveRelativePath("images/foo.svg", "../foo/bar.png"), "foo/bar.png");
	assertEquals(resolveRelativePath("images/foo.svg", "../../foo/bar.png"), "../foo/bar.png");
	assertEquals(resolveRelativePath("images/foo.svg", "../../foo/../baz/bar.png"), "../baz/bar.png");
	assertEquals(resolveRelativePath("images/quux/foo.svg", "../../foo/../baz/bar.png"), "baz/bar.png");

	assertEquals(resolveRelativePath("images/quux/foo.svg", "quarts/../baz/../"), "images/quux/");
	assertEquals(resolveRelativePath("images/quux/foo.svg", "quarts/../baz/.."), "images/quux");

	// Cases from real life
	assertEquals(resolveRelativePath("src/gen/svg/back.svg", "../../../src/images/back-shadows.png"), "src/images/back-shadows.png");
});

interface BuildRuleOpts {
	/**
	 * Anything that might influence the SVG -> PNG conversion /aside from/ the SVG itself, which is 'a code smell'
	 * (ideally, the SVG would reference images using global URIs; since Batik isn't going to understand
	 * our urn:sha1:... stuff, we might hash the images and link so the hash-based filenames
	 * inside the SVG....hmmm.....)
	 */
	additionalPrereqs?: string[],
}

function isSafeRelativePath(p:string) {
	if( !isRelativeFilePath(p) ) return false;
	if( p.startsWith("..") ) return false;
	return true;
}

export function svgRasterizationBuildRule(inputSvgFile:FilePath, targetSize:RectangleSize<number>, opts:BuildRuleOpts={}) : BuildRule {
	return {
		targetType: "file",
		prereqs: [inputSvgFile, ...opts.additionalPrereqs ?? []],
		async invoke(ctx:BuildContext) : Promise<void> {
			const resolver = await getActiveResolver(ctx);
			const imageArgs : NamedValueExpression[] = [];
			const referencedFiles : FilePath[] = [];
			for( const ref of scanXmlForRefs(await Deno.readTextFile(inputSvgFile)) ) {
				if( isRelativeFilePath(ref) ) {
					const projectRelativePath = resolveRelativePath(inputSvgFile, ref);
					if( !isSafeRelativePath(projectRelativePath) ) {
						throw new Error(
							`${inputSvgFile} references '${ref}', which is an 'unsafe path' ` +
							"(all referenced files are expected to be under current directory)"
						);
					}
					referencedFiles.push(projectRelativePath);
					//console.log(`${inputSvgFile} references '${ref}' (i.e. ${projectRelativePath})`);
					imageArgs.push(fileArg(projectRelativePath));
				}
			}
			imageArgs.push(fileArg(inputSvgFile))
			const expr = funcall(
				BATIK_RASTERIZE_FUNCREF, {
					"width": targetSize.width,
					"height": targetSize.height,
					"input-filename": inputSvgFile,
				}, imageArgs
			);
			
			const referencedFileBuildPromises : Promise<unknown>[] = [];
			for( const prereq of referencedFiles ) {
				referencedFileBuildPromises.push(ctx.builder.build(prereq, ctx));
			}
			await Promise.all(referencedFileBuildPromises);

			return resolver.checkOutFile(expr, ctx.targetName);
		},
	}
}
