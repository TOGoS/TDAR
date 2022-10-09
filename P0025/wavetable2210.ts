// deno-lint-ignore-file no-explicit-any
import { RWArrayLike, ReadonlyArrayLike } from './ArrayLike.ts';

/*

+ - (a b -- a + b)
* - (a b -- a * b)
- - (a b -- a - b)
/ - (a b -- a / b)
d - duplicate (a -- a a)
f - deFine (code name --)
g - get named (name -- value)
n - noise (input -- noise_value)
p - phase (0...1 for first cycle)
r - run (...args op -- ...returns)
s - sin (x -- sin(x turns))
0-9 - digit value
{ - begin literal string (nestable)
} - end literal string (-- string)

 */

interface Word {
	text : string;
	quoted : boolean;
}

interface ParseCtx {
	dict: ReadonlyMap<string,ParseOp>;
	braceDepth: number;
	quotedChars: string;
	handleDefault(this:unknown, code:string, ctx:ParseCtx) : ParseCtx;
	words?: Word[]; // Word output of most recent parse step
}

const braceParseDict : Map<string,ParseOp> = new Map();
const rootParseDict : Map<string,ParseOp> = new Map();
const lineCommentParseDict : Map<string,ParseOp> = new Map();

lineCommentParseDict.set('\n', {
	parse(_code:string, ctx:ParseCtx) : ParseCtx {
		return {
			braceDepth: ctx.braceDepth,
			dict: rootParseDict,
			handleDefault: parseDefaultUnquoted,
			quotedChars: '',
		}
	}
});

rootParseDict.set('{', {
	parse(_code:string, ctx:ParseCtx) : ParseCtx {
		return {
			braceDepth: 1,
			quotedChars: '',
			dict: braceParseDict,
			handleDefault: parseDefaultQuoted,
		}
	}		
});
braceParseDict.set('{', {
	parse(code:string, ctx:ParseCtx) : ParseCtx {
		return {
			braceDepth: ctx.braceDepth+1,
			quotedChars: ctx.quotedChars + code,
			dict: ctx.dict,
			handleDefault: ctx.handleDefault,
		}
	}
});
braceParseDict.set('}', {
	parse(code:string, ctx:ParseCtx) : ParseCtx {
		if( ctx.braceDepth == 1 ) {
			return {
				braceDepth: 0,
				dict: rootParseDict,
				handleDefault: parseDefaultUnquoted,
				quotedChars: '',
				words: [{text:ctx.quotedChars, quoted:true}],
			}
		} else {
			return {
				braceDepth: ctx.braceDepth-1,
				dict: ctx.dict,
				handleDefault: ctx.handleDefault,
				quotedChars: ctx.quotedChars+code,
			}
		}
	}
});
rootParseDict.set('#', {
	parse(_code:string, ctx:ParseCtx) : ParseCtx {
		return {
			dict: lineCommentParseDict,
			braceDepth: ctx.braceDepth,
			quotedChars: ctx.quotedChars,
			handleDefault: (_code:string, ctx:ParseCtx) => {
				// TODO: Only '#!' and '# ' are comments; '#ANYTHING-ELSE' could be
				// a parser directive
				return ctx;
			}
		}
		// comment to end of line
	}
});
const rootParseCtx : ParseCtx = {
	braceDepth: 0,
	quotedChars: '',
	handleDefault: parseDefaultUnquoted,
	dict: rootParseDict,
}

////

interface RunCtx {
	dict: ReadonlyMap<string,any>;
	dataStack: readonly any[];
}
interface CompileCtx {
	dict: ReadonlyMap<string,any>;
	program: StackOp[];
}
interface ParseOp {
	parse(code:string, ctx:ParseCtx) : ParseCtx;
}
interface StackOp {
	compile(ctx:CompileCtx) : CompileCtx;
	invoke(ctx:RunCtx) : RunCtx;
}
function isParseOp(thing:any) : thing is ParseOp {
	return thing != undefined && typeof((thing as any).parse) == 'function';
}

function isStackOp(thing:any) : thing is StackOp {
	return (thing as any).compile && (thing as any).invoke;
}

function parseDefaultUnquoted(code:string, ctx:ParseCtx) : ParseCtx {
	return {
		braceDepth: ctx.braceDepth,
		dict: ctx.dict,
		handleDefault: ctx.handleDefault,
		quotedChars: ctx.quotedChars,
		words: [{text:code, quoted:false}],
	}
}
function parseDefaultQuoted(code:string, ctx:ParseCtx) : ParseCtx {
	return {
		braceDepth: ctx.braceDepth,
		dict: ctx.dict,
		handleDefault: ctx.handleDefault,
		quotedChars: ctx.quotedChars + code,
	}
}

function parseChar(code:string, ctx:ParseCtx) : ParseCtx {
	const parseOp = ctx.dict.get(code);
	return parseOp == undefined ? ctx.handleDefault(code, ctx) : parseOp.parse(code, ctx);
}

function compileWord(word:Word, ctx:CompileCtx) : CompileCtx {
	if( word.quoted ) {
		return {
			dict: ctx.dict,
			program: ctx.program.concat(
				{
					compile: addSelfToProgram,
					invoke(ctx:RunCtx) : RunCtx {
						return {
							dataStack: ctx.dataStack.concat(word.text),
							dict: ctx.dict,
						}
					}
				}
			)
		}
	} else {
		const value = ctx.dict.get(word.text);
		if( value == undefined ) {
			throw new Error(`'${word}' undefined`);
		}
		if( isStackOp(value) ) {
			return value.compile(ctx);
		} else {
			throw new Error(`Don't know how to compile '${word}'`);
		}
	}
}

function run(word:Word, ctx:RunCtx) : RunCtx {
	if( word.quoted ) {
		return {
			dataStack: restack(ctx.dataStack, 0, word.text),
			dict: ctx.dict,
		}
	} else {
		const value = ctx.dict.get(word.text);
		if( value == undefined ) {
			throw new Error(`'${word.text}' undefined`);
		}
		if( isStackOp(value) ) {
			return value.invoke(ctx);
		} else {
			throw new Error(`Don't know how to invoke '${word.text}', `+value);
		}
	}
}

function addWord(ctx:CompileCtx,...words:StackOp[]) : CompileCtx {
	return {
		program: ctx.program.concat(...words),
		dict: ctx.dict,
	}
}
function addSelfToProgram(this:StackOp, ctx:CompileCtx) : CompileCtx {
	return addWord(ctx, this);
}
function restack(oldstack:readonly any[], popCount:number, ...pushed:readonly any[]) : any[] {
	return oldstack.slice(0, oldstack.length-popCount).concat(pushed);
}

const NOOP : StackOp = {
	compile(ctx:CompileCtx) : CompileCtx {
		return ctx;
	},
	invoke(ctx:RunCtx) : RunCtx {
		return ctx;
	},
}
const DUP_OP : StackOp = {
	compile: addSelfToProgram,
	invoke(ctx:RunCtx) : RunCtx {
		if( ctx.dataStack.length < 1 ) {
			throw new Error("Dup requires one argument, but stack's empty");
		}
		return {
			dataStack: ctx.dataStack.concat(ctx.dataStack[ctx.dataStack.length-1]),
			dict: ctx.dict,
		}
	}
}
const INVOKE_OP_OP : StackOp = {
	compile: addSelfToProgram,
	invoke(ctx:RunCtx) : RunCtx {
		const opToInvoke = ctx.dataStack[ctx.dataStack.length-1];
		if( isStackOp(opToInvoke) ) {
			return opToInvoke.invoke({
				dataStack: restack(ctx.dataStack, 1),
				dict: ctx.dict,
			});
		} else {
			throw new Error(`Can't invoke ${opToInvoke}`);
		}
	}
}
const GETVAR_OP : StackOp = {
	compile: addSelfToProgram,
	invoke(ctx:RunCtx) : RunCtx {
		if( ctx.dataStack.length < 1 ) {
			throw new Error("Can't 'get by name' with nothing on the stack");
		}
		const name = ctx.dataStack[ctx.dataStack.length-1];
		if( typeof(name) != 'string' ) {
			throw new Error(`'${name}' not a string; can't 'get by name'`);
		}
		const val = ctx.dict.get(""+name);
		if( val === undefined ) {
			throw new Error(`Variable '${name}' undefined`);
		}
		return {
			dataStack: restack(ctx.dataStack, 1, val),
			dict: ctx.dict,
		}
	},
}

function makeUserWord(ops:StackOp[]) : StackOp {
	return {
		compile(ctx:CompileCtx) : CompileCtx {
			return addWord(ctx, this);
		},
		invoke(ctx:RunCtx) : RunCtx {
			for( const op of ops ) {
				ctx = op.invoke(ctx);
			}
			return ctx;
		}
	}
}

const COMPILE_OP : StackOp = {
	compile: addSelfToProgram,
	invoke(ctx:RunCtx) : RunCtx {
		if( ctx.dataStack.length < 1 ) {
			throw new Error("Can't compile with nothing on the stack");
		}
		const source = ""+ctx.dataStack[ctx.dataStack.length-1];
		let parseCtx = rootParseCtx;
		let compileCtx : CompileCtx = {
			program: [],
			dict: ctx.dict,
		}
		for( const code of source ) {
			parseCtx = parseChar(code, parseCtx);
			if( parseCtx.words ) for(const word of parseCtx.words) {
				compileCtx = compileWord(word, compileCtx);
			}
		}
		return {
			dataStack: restack(ctx.dataStack, 1, makeUserWord(compileCtx.program)),
			dict: ctx.dict,
		};
	}
}

const DEFINE_WORD_OP : StackOp = {
	compile: addSelfToProgram,
	invoke(ctx:RunCtx) : RunCtx {
		if( ctx.dataStack.length < 2 ) {
			throw new Error("Can't 'define' without at least 2 things on the stack");
		}
		const name = ctx.dataStack[ctx.dataStack.length-1];
		const value = ctx.dataStack[ctx.dataStack.length-2];
		const newDict = new Map<string,any>(ctx.dict);
		newDict.set(name, value);
		return {
			dataStack: restack(ctx.dataStack, 2),
			dict: newDict,
		}
	}
}

function isNumArray(thing:any) : thing is ReadonlyArrayLike<number> {
	if( thing == undefined ) return false;
	if( typeof(thing as any).length != 'number' ) return false;
	if( thing.length > 0 && typeof(thing[0]) != 'number' ) return false;
	return true;
}

type UnaryScalarFunction = (a:number) => number;
type BinaryScalarFunction = (a:number, b:number) => number;

function doPossiblyVectorArithmetic1(scalarOp:UnaryScalarFunction, a:number|ReadonlyArrayLike<number>) : number|ReadonlyArrayLike<number> {
	if( isNumArray(a) ) {
		const result = new Float32Array(a.length);
		for( let i=0; i<result.length; ++i ) {
			result[i] = scalarOp(a[i]);
		}
		return result;
	} else {
		return scalarOp(+a);
	}
}
function doPossiblyVectorArithmetic2(scalarOp:BinaryScalarFunction, a:number|ReadonlyArrayLike<number>, b:number|ReadonlyArrayLike<number>) : number|ReadonlyArrayLike<number> {
	if( isNumArray(a) ) {
		if( isNumArray(b) ) {
			const result = new Float32Array(a.length);
			for( let i=0; i<result.length; ++i ) {
				result[i] = scalarOp(a[i], b[i]);
			}
			return result;
		} else {
			const result = new Float32Array(a.length);
			for( let i=0; i<result.length; ++i ) {
				result[i] = scalarOp(a[i], +b);
			}
			return result;
		}
	} else {
		if( isNumArray(b) ) {
			const result = new Float32Array(b.length);
			for( let i=0; i<result.length; ++i ) {
				result[i] = scalarOp(+a, b[i]);
			}
			return result;
		} else {
			return scalarOp(+a, +b);
		}
	}
}

function unaryNumericOp(name:string, scalarOp:UnaryScalarFunction) : StackOp {
	return {
		compile: addSelfToProgram,
		invoke(ctx:RunCtx) : RunCtx {
			if( ctx.dataStack.length < 1 ) {
				throw new Error(`'${name}' requires 1 argument, but stack size only ${ctx.dataStack.length}`)
			}
			const a = ctx.dataStack[ctx.dataStack.length-1];
			return {
				dataStack: restack(ctx.dataStack, 1, doPossiblyVectorArithmetic1(scalarOp, a)),
				dict: ctx.dict
			};
		}
	}
}
function binaryNumericOp(name:string, scalarOp:BinaryScalarFunction) : StackOp {
	return {
		compile: addSelfToProgram,
		invoke(ctx:RunCtx) : RunCtx {
			if( ctx.dataStack.length < 2 ) {
				throw new Error(`'${name}' used when stack size only ${ctx.dataStack.length}`)
			}
			const b = ctx.dataStack[ctx.dataStack.length-1];
			const a = ctx.dataStack[ctx.dataStack.length-2];
			return {
				dataStack: restack(ctx.dataStack, 2, doPossiblyVectorArithmetic2(scalarOp, a, b)),
				dict: ctx.dict
			};
		}
	}
}

if( import.meta.main ) {
	const programChunks = [
		"{{phase} g} {compile} g r {p} f"
	];
	for( const arg of Deno.args ) {
		if( !arg.startsWith("-") ) {
			programChunks.push(arg);
		} else {
			console.error(`Unrecognized argument: ${arg}`);
			Deno.exit(1);
		}
	}
	const WT_LENGTH = 1024;
	const program = programChunks.join(' ');
	const phase : RWArrayLike<number> = new Float32Array(WT_LENGTH);
	const noise : RWArrayLike<number> = new Float32Array(WT_LENGTH);
	for( let i=0; i<WT_LENGTH; ++i ) {
		phase[i] = i/WT_LENGTH;
		noise[i] = Math.random(); // TODO: Reproducible pseudo-randomness
	}

	const dict : Map<string,any> = new Map();
	dict.set(' ', NOOP);
	dict.set('\n', NOOP);
	dict.set('d', DUP_OP);
	dict.set('r', INVOKE_OP_OP);
	dict.set('g', GETVAR_OP);
	dict.set('sint', unaryNumericOp('sint', (a) => Math.sin(a*Math.PI*2)));
	dict.set('compile', COMPILE_OP);
	dict.set('phase', phase);
	dict.set('noise', noise);
	dict.set('f', DEFINE_WORD_OP);
	dict.set('+', binaryNumericOp('add', (a, b) => a+b));
	dict.set('-', binaryNumericOp('subtract', (a, b) => a-b));
	dict.set('*', binaryNumericOp('multiply', (a, b) => a*b));
	dict.set('/', binaryNumericOp('divide', (a, b) => a/b));
	for( let i=0; i<=9; ++i ) {
		dict.set(''+i, {
			compile: addSelfToProgram,
			invoke(ctx:RunCtx) : RunCtx {
				return {
					dataStack: restack(ctx.dataStack, 0, i),
					dict: ctx.dict,
				}
			}
		})
	}
	
	let parseCtx = rootParseCtx;
	let runCtx : RunCtx = {
		dataStack: [],
		dict: dict,
	}
	for( const code of program ) {
		parseCtx = parseChar(code, parseCtx);
		//console.log(`Parse '${code}':`, parseCtx);
		if( parseCtx.words ) for( const word of parseCtx.words ) {
			runCtx = run(word, runCtx);
		}
	}

	const res = runCtx.dataStack[runCtx.dataStack.length-1];
	if( typeof(res) == 'number' || typeof(res) == 'string' ) {
		console.log(res);
	} else if( isNumArray(res) ) {
		console.log("#SGTA/1.0");
		console.log("channel-count 1");
		console.log("sample-rate "+WT_LENGTH);
		const SAMPLES_PER_LINE = 8;
		let i=0;
		while( i < res.length ) {
			const strings = []; 
			const iLineEnd = Math.min(res.length, i+SAMPLES_PER_LINE);
			while( i<iLineEnd ) {
				strings.push(res[i++].toFixed(5));
			}
			console.log("sample-data "+strings.join(' '));
		}
	}
}
