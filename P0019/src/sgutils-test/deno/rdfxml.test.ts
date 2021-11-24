// deno-lint-ignore-file no-inferrable-types
import {
	SourceLocation, xmlEncodeText, xmlEncodeAttributeValue,
	XMLParser, XMLPieceType,
	SimpleXMLPiece, isEof, parseXml, encodeXmlPiece, EOF_INSTANCE
} from '../../sgutils/deno/rdfxml.ts';
import { assertEquals } from "https://deno.land/std@0.113.0/testing/asserts.ts";

function parseAndReencode(xml:string, sourceLocation:SourceLocation) : string {
	const piece = parseXml(xml, sourceLocation);
	const reEmitted : string[] = [];
	encodeXmlPiece(piece, chunk => reEmitted.push(chunk));
	return reEmitted.join('');
}

function testXmlRoundTrip(xml:string, sourceName:string) {
	assertEquals(parseAndReencode(xml, {filename: sourceName, lineNumber: 1, columnNumber: 1}), xml);
}
async function testXmlRoundTripFile(filename:string) {
	const xml = await Deno.readTextFile(filename);
	assertEquals(parseAndReencode(xml, {filename, lineNumber: 1, columnNumber: 1}), xml);
}

Deno.test("xmlEncodeText", () => {
	assertEquals(
		xmlEncodeText("foo&bar<baz&qu>ux\""),
		"foo&amp;bar&lt;baz&amp;qu&gt;ux\""
	);
});
Deno.test("xmlEncodeAttributeValue", () => {
	assertEquals(
		xmlEncodeAttributeValue("foo&bar<baz&qu>ux\""),
		"foo&amp;bar&lt;baz&amp;qu&gt;ux&quot;"
	);
});

function parseXmlPieces(xml:string, sourceName:string = "some test string") : SimpleXMLPiece[] {
	const pieces : SimpleXMLPiece[] = [];
	const sourceLocation = {filename:sourceName, lineNumber: 1, columnNumber: 1};
	const parser = new XMLParser(p => {
		if( !isEof(p) ) {
			pieces.push(p)
		}
	}, sourceLocation);
	parser.feed(xml);
	parser.feed(EOF_INSTANCE)
	return pieces;
}

Deno.test("parse XML text", () => {
	assertEquals(
		parseXmlPieces("foo &amp; bar", "foo+bar"),
		[{
			classRef: XMLPieceType.TEXT,
			value: "foo & bar",
			sourceLocation: {
				filename: "foo+bar",
				lineNumber: 1,
				columnNumber: 1,
			},
		}]
	)
});

Deno.test("parse XML self-closing tag", () => {
	assertEquals(
		parseXmlPieces("<foo/>", "fooslash"),
		[{
			classRef: XMLPieceType.OPEN_TAG,
			tagName: "foo",
			sourceLocation: {
				filename: "fooslash",
				lineNumber: 1,
				columnNumber: 1,
			},
		}, {
			classRef: XMLPieceType.CLOSE_TAG,
			tagName: "foo",
			isSelfClose: true,
			sourceLocation: {
				filename: "fooslash",
				lineNumber: 1,
				columnNumber: 1,
			},
		}]
	)
});

Deno.test("parse foo tag with bar and baz text", () => {
	assertEquals(
		parseXmlPieces("<foo>bar\nbaz</foo>", "foo-with-bar+baz-text"),
		[{
			classRef: XMLPieceType.OPEN_TAG,
			tagName: "foo",
			sourceLocation: {
				filename: "foo-with-bar+baz-text",
				lineNumber: 1,
				columnNumber: 1,
			},
		}, {
			classRef: XMLPieceType.TEXT,
			value: "bar\nbaz",
			sourceLocation: {
				filename: "foo-with-bar+baz-text",
				lineNumber: 1,
				columnNumber: 6,
			},
		}, {
			classRef: XMLPieceType.CLOSE_TAG,
			tagName: "foo",
			isSelfClose: false,
			sourceLocation: {
				filename: "foo-with-bar+baz-text",
				lineNumber: 2,
				columnNumber: 4,
			},
		}]
	);
});

Deno.test("parse foo tag with bar and baz text 2", () => {
	assertEquals(
		parseXmlPieces("<foo>&quot;bar&amp;baz&quot;</foo>", "foo-with-bar+baz-text2"),
		[{
			classRef: XMLPieceType.OPEN_TAG,
			tagName: "foo",
			sourceLocation: {
				filename: "foo-with-bar+baz-text2",
				lineNumber: 1,
				columnNumber: 1,
			},
		}, {
			classRef: XMLPieceType.TEXT,
			value: "\"bar&baz\"",
			sourceLocation: {
				filename: "foo-with-bar+baz-text2",
				lineNumber: 1,
				columnNumber: 6,
			},
		}, {
			classRef: XMLPieceType.CLOSE_TAG,
			tagName: "foo",
			isSelfClose: false,
			sourceLocation: {
				filename: "foo-with-bar+baz-text2",
				lineNumber: 1,
				columnNumber: 29,
			},
		}]
	);
});

Deno.test("tag with attributes", () => {
	assertEquals(
		parseXmlPieces("<x:foo x:bar=\"quux1\"\n  x:specialChars=\"&quot;&lt;\"/>", "x-foo-with-attributes"),
		[{
			classRef: XMLPieceType.OPEN_TAG,
			tagName: "x:foo",
			sourceLocation: {
				filename: "x-foo-with-attributes",
				lineNumber: 1,
				columnNumber: 1,
			},
		}, {
			classRef: XMLPieceType.ATTRIBUTE,
			name: "x:bar",
			value: "quux1",
			sourceLocation: {
				filename: "x-foo-with-attributes",
				lineNumber: 1,
				columnNumber: 8,
			},
		}, {
			classRef: XMLPieceType.ATTRIBUTE,
			name: "x:specialChars",
			value: "\"<",
			sourceLocation: {
				filename: "x-foo-with-attributes",
				lineNumber: 2,
				columnNumber: 3,
			},
		}, {
			classRef: XMLPieceType.CLOSE_TAG,
			tagName: "x:foo",
			isSelfClose: true,
			sourceLocation: {
				filename: "x-foo-with-attributes",
				lineNumber: 1,
				columnNumber: 1,
			},
		}]
	);
});

//// Round-trip tests

Deno.test('parse and re-encode 1', () => {
	return testXmlRoundTrip("<foo>bar <baz quux=\"xyz &quot;123&quot;\"/> four five six\nseven</foo>\n  trailer!\n", "parse-and-reencode-1.xml");
});

Deno.test('parse and re-encode 2', () => {
	// Multiple attributes of the same name are not valid XML,
	// but enforcing that is out of scope of this simple parser.
	return testXmlRoundTrip(
		"\nPreamble! \"I love cats!\"\n<foo/> <foo xmlns=\"http://example.com/Foo/\" xmlns:love=\"http://example.com/Love/\">" +
		"<bar baz=\"quux\" baz=\"quux2\" love:cats=\"&quot;Mabel&quot;, 'Wolfie'\"/></foo>",
		"parse-and-reencode-2.xml");
});

Deno.test('parse and re-encode tog-music-work-9.rdf', () => {
	return testXmlRoundTripFile('src/test-data/tog-music-work-9.rdf');
})

/*
const commitRdfFile = await Deno.open("src/example-data/tog-music-work-9.rdf")
const readableStream : ReadableStream = readableStreamFromReader(commitRdfFile);
const readableTextStream = readableStream.pipeThrough(new TextDecoderStream("utf-8"));
for await (const str of readableTextStream) {
	console.log("Read string: "+str);
}
*/
