// This is in its own file separate from other expressions[.ts]
// because while it may be a common enough type for my use that other libraries want to import it,
// it is by design relatively specific to TDAR's needs.

import {
	LiteralNumberExpression,
	LiteralStringExpression,
	SubjectExpression,
	SHA1URNExpression,
} from './expressions.ts';

export type SimplifiedExpression =
	LiteralNumberExpression|LiteralStringExpression|
	SHA1URNExpression|SubjectExpression<SHA1URNExpression>;

/** Either a literal value, a hash URI reference, or an RDFSubject thing */
export default SimplifiedExpression;
