import RationalNumber, * as rat from './RationalNumber.ts';
import Unit, { UnitTable, getUnit } from './Unit.ts';

export default interface ComplexAmount {[unitName:string]: RationalNumber}

export function scale(a:ComplexAmount, s:number|RationalNumber):ComplexAmount {
	s = rat.from(s);
	if( s.numerator == s.denominator ) return a;

	const res:ComplexAmount = {};
	for( const unitCode in a ) {
		res[unitCode] = rat.multiply(a[unitCode], s);
	}
	return res;
}

export function add(a:ComplexAmount, b:ComplexAmount):ComplexAmount {
	const res:ComplexAmount = {};
	for( const unitCode in a ) {
		res[unitCode] = a[unitCode];
	}
	for( const unitCode in b ) {
		if( res[unitCode] == undefined ) {
			res[unitCode] = b[unitCode];
		} else {
			res[unitCode] = rat.add(res[unitCode], b[unitCode]);
		}
	}
	return res;
}

export function subtract(a:ComplexAmount, b:ComplexAmount) : ComplexAmount {
	const res:ComplexAmount = {};
	for( const unitCode in a ) {
		res[unitCode] = a[unitCode];
	}
	for( const unitCode in b ) {
		if( res[unitCode] == undefined ) {
			res[unitCode] = rat.multiply(b[unitCode], -1);
		} else {
			res[unitCode] = rat.subtract(res[unitCode], b[unitCode]);
		}
	}
	return res;
}

export function format(amt:ComplexAmount) : string {
	const parts:string[] = [];
    for( const u in amt ) {
        parts.push(rat.format(amt[u])+u);
    }
    return parts.join("+");
}

export function parse(caStr:string, unitTable:UnitTable):ComplexAmount {
	// TODO: Derive regex from the available units
	const m = /^(.*)(in|mm|vcvpx|board)$/.exec(caStr);
	if( m == null ) throw new Error("Invalid complex amount string: '"+caStr+"'");
	const unitName:string = m[2];
	const _unit = getUnit(unitName, unitTable);
	return {
		[unitName]: rat.parse(m[1])
	}
}

/** Decode in a way that may be slightly faster, but less accurate, than decode */
export function decodeFloatily(amount:ComplexAmount, resultUnit:Unit, unitTable:UnitTable):number {
	let total = 0;
	for( const unitName in amount ) {
		if( unitName == resultUnit.name ) {
			total += amount[unitName].numerator / amount[unitName].denominator;
		} else {
			const unit = getUnit(unitName, unitTable);
			const value = unit.unitValue.numerator * amount[unitName].numerator / unit.unitValue.denominator / amount[unitName].denominator;
			total += resultUnit.unitValue.denominator * value / resultUnit.unitValue.numerator;
		}
	}
	return total;
}

export function rationalize(amount:ComplexAmount, resultUnit:Unit, unitTable:UnitTable):RationalNumber {
	let total : RationalNumber = {numerator: 0, denominator: 1};
	for( const unitName in amount ) {
		if( unitName == resultUnit.name ) {
			total = rat.add(total, amount[unitName]);
		} else {
			const unit = getUnit(unitName, unitTable);
			const value = rat.multiply(amount[unitName], unit.unitValue);
			const valueInTargetUnit = rat.divide(value, resultUnit.unitValue);
			total = rat.add(total, valueInTargetUnit);
		}
	}
	return rat.simplify(total);
}

export function decode(amount:ComplexAmount, resultUnit:Unit, unitTable:UnitTable):number {
	return rat.toNumber(rationalize(amount, resultUnit, unitTable));
}

/**
 * True if it has no non-zero components.
 * Rationalize first if you need to compare mixed units.
 */
export function isStrictlyZero(a:ComplexAmount) : boolean {
	for( const u in a ) {
		if( a[u].numerator != 0 ) return false;
	}
	return true;
}

/** Returns true if the amounts are the same and in the same terms */
export function areStrictlyEqual(a:ComplexAmount, b:ComplexAmount) : boolean {
	return isStrictlyZero(subtractComplexAmounts(a, b));
}


// Old, verbose names, for backward compatibility:
export const decodeComplexAmount = decode;
export const parseComplexAmount = parse;
export const formatComplexAmount = format;
export const addComplexAmounts = add;
export const subtractComplexAmounts = subtract;
export const scaleComplexAmount = scale;
