/*
 * A symbol that can be used as an attribute on some object E to indicate
 * how that object should be interpreted as a value.
 * Value of said attribute should be a URI string.
 */
export const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");
export const UNIT_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/unit");

export type URI           = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/URI"};
export type FilePath      = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/FilePath"};
export type Slug          = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/Slug"};
export type LiteralString = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/Literal"};

export const URI_SCHEMA_REF : URI = "http://ns.nuke24.net/Synx/Schema/URI";
export const NAME_SCHEMA_REF : URI = "http://ns.nuke24.net/Synx/Schema/Name";
export const FILE_PATH_SCHEMA_REF : URI = "http://ns.nuke24.net/Synx/Schema/FilePath";
export const LITERAL_SCHEMA_REF : URI = "http://ns.nuke24.net/Synx/Schema/Literal";
