import ComplexAmount, * as camt from './ComplexAmount.ts'
import RationalNumber, * as rat from './RationalNumber.ts';
import Unit from './Unit.ts';
import { INCH, FOOT, distanceUnits } from './units.ts';

function assertRatsEqual(expected:RationalNumber, actual:RationalNumber, onErrorMessage:string) {
	if( !rat.areEqual(expected, actual) ) {
		 throw new Error("Expected " +rat.format(expected)+" got "+rat.format(actual)+": "+onErrorMessage);
	}
}
function assert(success:boolean, onErrorMessage:string) {
	if( !success ) {
		 throw new Error(onErrorMessage);
	}
}

Deno.test("rationalization", () => {
	assertRatsEqual(
		camt.rationalize({
			"foot": {numerator: 1, denominator: 1}
		}, INCH, distanceUnits ),
		{numerator: 12, denominator: 1},
		"rationalize(1 foot) should = 12 inches"
	);

	assertRatsEqual(
		camt.rationalize({
			"foot": {numerator: 1, denominator: 1},
			"inch": {numerator: 6, denominator: 1},
		}, INCH, distanceUnits ),
		{numerator: 18, denominator: 1},
		"rationalize(1'6\") should = 18\""
	);

	assertRatsEqual(
		camt.rationalize({
			"foot": {numerator: 3, denominator: 2},
			"inch": {numerator: 6, denominator: 1},
		}, INCH, distanceUnits ),
		{numerator: 24, denominator: 1},
		"rationalize(3/2' + 6\") should = 24\""
	);
});

Deno.test("strict equality", () => {
	assert(camt.areStrictlyEqual(
		{"foot": {numerator: 1, denominator: 10}},
		{"foot": {numerator: 10, denominator: 100}},
	), "1/10' should = 10/100'");
});

Deno.test("strict equality, that zeroes are ignored", () => {
	assert(camt.areStrictlyEqual(
		{
			"foot": {numerator: 1, denominator: 10},
			"inch": {numerator: 0, denominator: 12345},
		},
		{
			"foot": {numerator: 10, denominator: 100},
			"mm": {numerator: 0, denominator: 12345},
			"a-horse-named-bob": {numerator: 0, denominator: 12345},
		},
	), "1/10' should = 10/100'");
});

Deno.test("mixed units are not strictly equal", () => {
	assert(!camt.areStrictlyEqual(
		{"foot": {numerator: 1, denominator: 1}},
		{"inch": {numerator: 12, denominator: 1}},
	), "1' should not be considered strictly equal to 12\"");
});

Deno.test("is strictly zero", () => {
	assert(camt.isStrictlyZero(
		{},
	), "empty ComplexAmount should be considered strictly zero");

	assert(camt.isStrictlyZero(
		{
			"foot": {numerator: 0, denominator: 1},
		},
	), "ComplexAmount with single zero element should be considered strictly zero");

	assert(camt.isStrictlyZero(
		{
			"foot": {numerator: 0, denominator: 1},
			"millimeter": {numerator: 0, denominator: 1},
			"mr-benny": {numerator: 0, denominator: 1},
		},
	), "even when foreign units are specified, as long as numerator = 0, it should be zero");

	assert(!camt.isStrictlyZero(
		{
			"foot": {numerator: 0, denominator: 1},
			"millimeter": {numerator: 0, denominator: 1},
			"mr-benny": {numerator: 1, denominator: 99999},
		},
	), "any non-zero numerator makes a ComplexAmount not strictly zero!");
});


Deno.test("is strictly zero doesn't know about mixed units", () => {
	assert(!camt.isStrictlyZero(
		{
			"foot": {numerator: 1, denominator: 1},
			"inch": {numerator: -12, denominator: 1}
		},
	), "1' - 12\" is not *strictly* zero");
});
