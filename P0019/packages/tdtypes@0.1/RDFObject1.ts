//import SourceLocation from './SourceLocation.ts';
import SourceLocation from './SourceLocation.ts';
import { SCHEMA_SYMBOL } from './synx.ts';

type LiteralString = string&{[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/Literal"}
type URI = string&{[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/URI"}

export default interface RDFObject1 {
	[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/RDFObject1",
	uri?: URI,
	simpleValue?: LiteralString,
	attributes?: {[attr:string] : RDFObject1[]},
	sourceLocation?: SourceLocation,
}
