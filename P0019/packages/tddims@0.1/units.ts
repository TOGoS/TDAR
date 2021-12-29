import ComplexAmount from "./ComplexAmount.ts";
import Unit from "./Unit.ts";

export const INCH : Unit = {
	unitValue: {numerator:254, denominator:10000},
	name: "inch",
	abbreviation: "in",
	aliases: ["inch", "in", '"', "inch", "inches"],
};

export const FOOT : Unit = {
	unitValue: {numerator:254*12, denominator:10000},
	name: "foot",
	abbreviation: "ft",
	aliases: ["foot", "ft", "'", "feet"],
};

export const MM : Unit = {
	unitValue: {numerator:1, denominator:1000},
	name: "millimeter",
	abbreviation: "mm",
	aliases: ["millimeter", "mm", "millimeters"],
};

export const CM : Unit = {
	unitValue: {numerator:1, denominator:100},
	name: "centimeter",
	abbreviation: "cm",
	aliases: ["centimeter", "cm", "centimeters"],
};

export const METER : Unit = {
	unitValue: {numerator:1, denominator:1},
	name: "meter",
	abbreviation: "m",
	aliases: ["meter", "m", "meters"],
};

export const distanceUnits:{[k:string]:Unit} = {
	"inch": INCH,
	"foot": FOOT,
	"millimeter": MM,
	"centimeter": CM,
	"meter": METER,
}

export function amount(unitName:string, numerator:number, denominator=1):ComplexAmount {
	return { [unitName]: {numerator, denominator} };
}
export function inches(numerator:number, denominator=1):ComplexAmount {
	return amount("inch", numerator, denominator);
}
export function millimeters(numerator:number, denominator=1):ComplexAmount {
	return amount("millimeter", numerator, denominator);
}

export const ONE_INCH:ComplexAmount = inches(1);
export const ONE_MM:ComplexAmount = millimeters(1);
