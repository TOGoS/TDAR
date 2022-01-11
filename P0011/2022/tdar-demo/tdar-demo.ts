// Follow along in the REPL

// TDAR = 'TOGoS's Deno Active Resolver'.
// What does that mean?

import { Expression, uriToExpression, expressionToUri, literalValueExpression, filePathToExpression } from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';
import * as tdu from './tdar-utils.ts'; // 'tdu' = 'TDAR demo utils'
import { createDemoResolverFromEnv } from 'SGP0019PACKAGES/sgutils@0.1/activetool.ts';
//import { createDemoResolverFromEnv } from 'C:/Users/TOGoS/stuff/proj/SynthGen2100/P0020/';

function header(text:string) {
	console.log()
	console.log(`## ${text}`);
	console.log()
}
async function demonstrate(desc:string, value:unknown) {
	console.log(`${desc}`, await value);
}

demonstrate(
	"A literal value expression",
	literalValueExpression("Hello, world!")
);

demonstrate(
	"A number expression",
	literalValueExpression(123.25)
);

// Variables are a misnomer.  It doesn't know about variables.
// But symbol that mean other things...

header("Function application expressions");

demonstrate(
	"A function application expression",
	tdu.funcall(
		tdu.CONCAT.functionRef, {"item": "foo"}, {"item": "bar"}
	)
);

demonstrate(
	"A file expression",
	filePathToExpression("hello-world.txt")
);

demonstrate(
	"literal string expression URI",
	expressionToUri(literalValueExpression("Hello, world!"))
);

try {
	demonstrate(
		"literal number expression URI",
		expressionToUri(literalValueExpression(123.25))
	);
} catch( _ ) {
	console.log("Loil that's right there's currently no URI representation of literal number expressions")
}

const concatExpression = tdu.funcall(
	tdu.CONCAT.functionRef, {"item": "foo"}, {"item": "bar"}
);

demonstrate(
	"Active: URI",
	expressionToUri(concatExpression)
);

const concatExpression2 = tdu.funcall(
	tdu.CONCAT.functionRef, {"item": filePathToExpression("hello-world.txt")}, {"item": "Also goodbye"}
);

demonstrate(
	"Concat file and literal string",
	concatExpression2
);

demonstrate(
	"Concat file and literal string as active: URI",
	expressionToUri(concatExpression2)
);

// Show netkernel.io

header("Evaluation");

// Evaluation can be complex!  Resolving files to an immutable reference to their current contents.  Caching function results.  Etc.

const resolver = await createDemoResolverFromEnv(Deno.env);

const literalHelloWorld = literalValueExpression("Hello, world!");

await demonstrate(
	"Resolve literal string",
	resolver.resolve(literalHelloWorld)
);

const literal123 = literalValueExpression(123);

await demonstrate(
	"Resolve literal number",
	resolver.resolve(literal123)
);

// Those weren't very interesting!
// Something more interesting:

const helloWorldDotTxtExpression = filePathToExpression("hello-world.txt");

await demonstrate(
	"Resolve file",
	resolver.resolve(helloWorldDotTxtExpression)
);

const resolvedHelloWorldDotTxtExpression = await resolver.resolve(helloWorldDotTxtExpression);

await demonstrate(
	"Where is that stored?",
	resolver.getFile(resolvedHelloWorldDotTxtExpression)
)
await demonstrate(
	"Contents of that file",
	resolver.getFile(resolvedHelloWorldDotTxtExpression).then(Deno.readTextFile)
)

/// Okay some real stuff!

header("Evaluation of function applications");

const concatResult = await resolver.resolve(concatExpression2);

await demonstrate(
	"Resolve that concatenation expression",
	concatResult
);

// Currently I make you do resolve, then getString, but maybe they could be combined.
// Then caller doesn't need to know about 'simplified expressions'
await demonstrate(
	"That result as a string",
	resolver.getString(concatResult)
);

await demonstrate(
	"Check it out as a file",
	resolver.checkOutFile(concatResult, "concatted.txt").then(_ => "ok")
);

header("More interesting stuff!")

// Let's rasterize an SVG!
// Wanting to turn SVGs into PNGs without duplicating effort
// was the whole wad of yak hair that this system was created to solve in the first place!

import { svgRasterizationExpression } from './batraz.ts';

const svgLogoSvgExpression = uriToExpression("https://upload.wikimedia.org/wikipedia/commons/4/4f/SVG_Logo.svg");

demonstrate(
	"An SVG file",
	svgLogoSvgExpression
);

const width=128;
const height=128;

const rasterizeThatSvg = await svgRasterizationExpression(svgLogoSvgExpression, {width, height});
demonstrate(
	"An expression to rasterize it",
	rasterizeThatSvg,
);
demonstrate(
	"Do it!  And check out the file",
	resolver.checkOutFile(rasterizeThatSvg, `SVG_Logo.${width}x${height}.png`),
);


header("Rasterization involving multiple files")

const backPanelSvgFilePath = "src/gen/svg/back.svg";

const backPanelRasterizationExpression = await svgRasterizationExpression(backPanelSvgFilePath, {
	width: 19 * 72, // Not exactly right lol
	height: 1.75 * 72,
});
demonstrate(
	"Rasterization expression for 'back panel', which references some image files",
	backPanelRasterizationExpression
);

demonstrate(
	"'back panel' rasterization result",
	resolver.resolve(backPanelRasterizationExpression),
);
demonstrate(
	"'back panel' checkout",
	resolver.checkOutFile(backPanelRasterizationExpression, "back-panel.png"),
);
