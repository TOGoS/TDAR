// deno-lint-ignore-file no-inferrable-types
import {
	SourceLocation, xmlEncodeText, xmlEncodeAttributeValue,
	XMLParser, XMLPiece, XMLPieceType,
	isEof, parseXml, encodeXmlPieces, EOF_INSTANCE
} from './xmlio.ts';
import { assertEquals } from "https://deno.land/std@0.113.0/testing/asserts.ts";

function parseAndReencode(xml:string, sourceLocation:SourceLocation) : string {
	const pieces = parseXml(xml, sourceLocation);
	const reEmitted : string[] = [];
	encodeXmlPieces(pieces, chunk => reEmitted.push(chunk));
	return reEmitted.join('');
}

function testXmlRoundTrip(xml:string, sourceName:string) {
	assertEquals(parseAndReencode(xml, {filename: sourceName, lineNumber: 1, columnNumber: 1}), xml);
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

function parseXmlPieces(xml:string, sourceName:string = "some test string") : XMLPiece[] {
	const pieces : XMLPiece[] = [];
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
	return testXmlRoundTrip(`<Commit xmlns="http://ns.nuke24.net/ContentCouch/" xmlns:dc="http://purl.org/dc/terms/" xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">
	<parent rdf:resource="x-rdf-subject:urn:bitprint:SQAOTQDA6DDXSY52UNQCUUTCWZKTQIYD.WXCDZDUMYZSERNXXHUNCYQ4AMDVI2UA4BHUFWCY"/>
	<parent rdf:resource="x-rdf-subject:urn:bitprint:F3LGNN3VBI7FDZ4LZR4OLLSVKKIXFHIB.PWDX4JU5IRUR7E3FVAN4OUXWP4W7OUBOLYGITJQ"/>
	<target rdf:resource="x-rdf-subject:urn:bitprint:ZOYKSXAVX5JJBN5SQ5GNN77TA5LS2WAY.GR57TR5V4ZTFM7MDCVJWIKYYTYBT4VYVGRX5P3Q"/>
	<dc:created>2021-01-17 09:33:33 GMT</dc:created>
	<dc:creator>store-music-work.bat v2020-01-04b</dc:creator>
	<dc:description>Tina</dc:description>
	</Commit>`, 'tog-music-work-9.rdf');
})
