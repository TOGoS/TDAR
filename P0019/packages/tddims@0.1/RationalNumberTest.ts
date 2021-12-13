import RationalNumber, {
    add,
    areEqual as ratsAreEqual,
    format, parse,
    simplify as simplifyRationalNumber,
} from "./RationalNumber.ts";

// deno-lint-ignore no-explicit-any
function assertEquals(expected:any, actual:any, onErrorMessage:string) {
    if( actual != expected ) {
        throw new Error("Expected " +expected+" got "+actual+": "+onErrorMessage);
    }
}

function assert(success:boolean, onErrorMessage:string) {
    if( !success ) {
        throw new Error(onErrorMessage);
    }
}

function assertSameRat(expected:RationalNumber, actual:RationalNumber, description:string) {
    assertEquals(expected.numerator, actual.numerator, description+" numerator");
    assertEquals(expected.denominator, actual.denominator, description+" denominator");
}

function _testParse(expected:RationalNumber, input:string) {
    assertSameRat(expected, parse(input), "parse('"+input+"')");
}

function testParse() {
    _testParse(rat(125,1000), "0.125");
    _testParse(rat(-1,3), "-1/3");
    _testParse(rat(10,1), "10");
    _testParse(rat(1,10), "1/10");
}


function _testSimplify(expected:RationalNumber, input:RationalNumber) {
    const formatted = format(input);
    assertSameRat(expected, simplifyRationalNumber(input), "simplify("+formatted+")");
}

function rat(numerator:number, denominator:number):RationalNumber {
    return {numerator, denominator};
}

function testSimplify() {
    _testSimplify(rat(1,1), rat(1,1));
    _testSimplify(rat(-1,3), rat(12,-36));
    _testSimplify(rat(3,1), rat(36,12));
    _testSimplify(rat(3,1), rat(-36,-12));
    _testSimplify(rat(0.1,1), rat(0.1,1));
}

function _testAdd(expected:RationalNumber, a:RationalNumber, b:RationalNumber) {
    assertSameRat(expected, add(a, b), format(a)+" + "+format(b));
}

function testAdd() {
    _testAdd(rat(2,1), rat(1,1), rat(1,1));
    _testAdd(rat(13,8), rat(3,2), rat(1,8));
    _testAdd(rat(5,6), rat(1,2), rat(1,3));
}

function _testFormat(expected:string, a:RationalNumber) {
    assertEquals(expected, format(a), "format("+a.numerator+"/"+a.denominator+")");
}

function testFormat() {
    _testFormat("1", rat(1,1));
    _testFormat("0.1", rat(0.1,1));
    _testFormat("0.1/2", rat(0.1,2));
    _testFormat("1/2", rat(1,2));
    _testFormat("-13/8", rat(-13,8));
}

function _testEqual(an:number, ad:number, bn:number, bd:number) {
    const a = {numerator:an, denominator:ad};
    const b = {numerator:bn, denominator:bd};
    assert(ratsAreEqual(a, b), `Expected that ${format(a)} == ${format(b)}, but areEqual returned false`);
}

function _testNotEqual(an:number, ad:number, bn:number, bd:number) {
    const a = {numerator:an, denominator:ad};
    const b = {numerator:bn, denominator:bd};
    assert(!ratsAreEqual(a, b), `Expected that ${format(a)} != ${format(b)}, but areEqual returned true`);
}

function testEqual() {
    _testEqual(100, 1, 100, 1);
    _testEqual(100, 1, 200, 2);
    _testEqual(200, 2, 100, 1);
    _testEqual(0.5, 1, 1, 2);
    _testEqual(66, 2, 99, 3);
}

function testNotEqual() {
    _testNotEqual(100, 1, 200, 1);
    _testNotEqual(100, 1, 100, 2);
    _testNotEqual(200, 1, 100, 2);
}


Deno.test("Parsing rational numbers", testParse);
Deno.test("Simplifying rational numbers", testSimplify);
Deno.test("Adding rational numbers", testAdd);
Deno.test("Formatting rational numbers", testFormat);
Deno.test("Checking equality of rational numbers", testEqual);
Deno.test("Checking inequality of rational numbers", testNotEqual);
