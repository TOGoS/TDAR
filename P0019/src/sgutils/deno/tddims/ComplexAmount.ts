import RationalNumber, { from, multiply, add, parse, format } from './RationalNumber.ts';
import Unit, { UnitTable, getUnit } from './Unit.ts';

export default interface ComplexAmount {[unitName:string]: RationalNumber}

export function scaleComplexAmount(a:ComplexAmount, s:number|RationalNumber):ComplexAmount {
	s = from(s);
	if( s.numerator == s.denominator ) return a;

	const res:ComplexAmount = {};
	for( const unitCode in a ) {
		res[unitCode] = multiply(a[unitCode], s);
	}
	return res;
}

export function addComplexAmounts(a:ComplexAmount, b:ComplexAmount):ComplexAmount {
	const res:ComplexAmount = {};
	for( const unitCode in a ) {
		res[unitCode] = a[unitCode];
	}
	for( const unitCode in b ) {
		if( res[unitCode] == undefined ) {
			res[unitCode] = b[unitCode];
		} else {
			res[unitCode] = add(res[unitCode], b[unitCode]);
		}
	}
	return res;
}

export function formatComplexAmount(amt:ComplexAmount):string {
	const parts:string[] = [];
    for( const u in amt ) {
        parts.push(format(amt[u])+u);
    }
    return parts.join("+");
}

export function parseComplexAmount(caStr:string, unitTable:UnitTable):ComplexAmount {
	// TODO: Derive regex from the available units
	const m = /^(.*)(in|mm|vcvpx|board)$/.exec(caStr);
	if( m == null ) throw new Error("Invalid complex amount string: '"+caStr+"'");
	const unitName:string = m[2];
	const _unit = getUnit(unitName, unitTable);
	return {
		[unitName]: parse(m[1])
	}
}

export function decodeComplexAmount(amount:ComplexAmount, nativeUnit:Unit, unitTable:UnitTable):number {
	let total = 0;
	for( const unitName in amount ) {
		if( unitName == nativeUnit.name ) {
			total += amount[unitName].numerator / amount[unitName].denominator;
		} else {
			const unit = getUnit(unitName, unitTable);
			const value = unit.unitValue.numerator * amount[unitName].numerator / unit.unitValue.denominator / amount[unitName].denominator;
			total += nativeUnit.unitValue.denominator * value / nativeUnit.unitValue.numerator;
		}
	}
	return total;
}
