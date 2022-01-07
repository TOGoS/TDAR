/**
 * A point or range of characters, presumably in source code of some sort.
 *
 * This exact format is used by various projects,
 * so don't change the names.
 * 
 * Line and column numbers are 1-based, because that is the convention for text files.
 * lineNumber and columnNumber indicate the point before the first character,
 * (0 characters into a file is 1,1, awkwardly), and endLineNumber
 * and endColumnNuymber indicate the point after the last character, which means that,
 * for a range on a single line, endColumnNumber - columnNumber gives the length in characters.
 */
 export default interface SourceLocation {
	filename: string,
	lineNumber: number,
	columnNumber: number,
	endLineNumber?: number,
	endColumnNumber?: number,
}
