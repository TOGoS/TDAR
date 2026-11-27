// Expression stuff intended to be compatible with TOGVM and TDAR.
// Maybe should be extracted to some shared 'file expressions' library someday.

export const SCHEMA_SYMBOL = Symbol.for("http://ns.nuke24.net/Synx/schema");

export type URI           = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/URI"};
export type FileURI =`file:${URI}` & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/URI"};
export type LiteralString = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/Literal"};
export type FilePath      = string & {[SCHEMA_SYMBOL]?: "http://ns.nuke24.net/Synx/Schema/FilePath"};

// Slightly more strict than the one from tdtypes
export interface BlobLike1 {
	/** If this blob is backed by a file, filePath is the path to it */
	filePath? : FilePath;
	/**
	 * If this blob is backed by a file,
	 * fileSystemId may contain some unique identifier of the filesystem.
	 */
	fileSystemId?: string;
	/**
	 * Return an [async] iteratable that wil provide the blob's chunks.
	 * 
	 * 3 modes of operation regarding re-use of buffers:
	 * - default (buffer = undefined) :: each chunk is a unique, immutable Uint8Array
	 * - zero-length buffer provided :: iterator may re-use a buffer, but not the one provided
	 * - non-zero-length buffer provided :: iterator may re-use a buffer, and it may be the one provided
	 * 
	 * @param {Uint8Array} [buffer] a buffer into which chunk data MAY be stored.
	 *   If undefined, each Uint8Array from the resulting iterator should be unique and immutable.
	 *   If a buffer is provided, chunks may re-use the same buffer, which MAY
	 *   be the one provided.  If the provided buffer is of length zero,
	 *   (e.g. if ALLOW_BUFFER_REUSE is passed in) then that buffer cannot be used for non-empty
	 *   chunks, and the iterator must provide its own (either unique per chunk).
	 */
	getChunkIterable(buffer?:Uint8Array) : Iterable<Uint8Array>|AsyncIterable<Uint8Array>;
}
export function isBlobLike1(blob:BlobLike1|unknown) : blob is BlobLike1 {
	if( typeof(blob) != 'object' ) return false;
	if( typeof((blob as Record<string,unknown>).getChunkIterable) == 'function' ) return true;
	return false;
}



export interface VariableExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/Variable",
	variableName: string,
}
export interface FileExpression extends VariableExpression {
	variableName: `file:${string}`
}
export interface LiteralStringExpression {
	classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
	literalValue: string|BlobLike1,
}

export type SourceExpression = FileExpression|LiteralStringExpression;

function uriToFilePath(uri:URI) : FilePath|undefined {
	return uri.startsWith("file:") ? decodeURIComponent(uri.substring(5)) : undefined;
}
export function expressionToFilePath(v:SourceExpression) : FilePath|undefined  {
	if( v.classRef == "http://ns.nuke24.net/TOGVM/Expression/Variable" ) {
		return uriToFilePath(v.variableName);
	} else {
		return undefined;
	}
}

export function isFileExpression(expr:SourceExpression) : expr is FileExpression {
	return expr.classRef == "http://ns.nuke24.net/TOGVM/Expression/Variable" && expr.variableName.startsWith("file:");
}

//// The actions

export interface WriteFile {
	classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/WriteFile",
	sourceExpression: SourceExpression,
	targetPath: FilePath,
}
export interface LinkFile {
	classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/LinkFile",
	sourcePath: FilePath,
	targetPath: FilePath,
}
export interface RenameFile {
	classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/RenameFile",
	sourcePath: FilePath,
	targetPath: FilePath,
}
export interface AppendFile {
	classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/AppendFile",
	sourceExpression: SourceExpression,
	targetPath: FilePath,
}
export interface MakeDirectory {
	classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/MakeDirectory",
	targetPath: FilePath,
}
export interface RemoveFile {
	classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/RemoveFile",
	targetPath: FilePath,
}
export interface RemoveFileOrDirectory {
	classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/RemoveFileOrDirectory",
	targetPath: FilePath,
}
export interface FallbackFSAction {
	classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/FallbackFSAction",
	goalDescription?: string,
	alternatives: FSAction[],
}
export interface SerialFSAction {
	classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/SerialFSAction",
	components: FSAction[],
}

export interface FileRequirements {
	classRef?: "http://ns.nuke24.net/SynthGen2100/FSAction/FileRequirements",
	exists?: boolean,
	isFile?: boolean,
	isDirectory?: boolean,
	isSymlink?: boolean,
	minimumSizeBytes?: number,
}

export interface AssertFileInfo {
	classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/AssertFileInfo",
	targetPath: FilePath,
	targetRequirements: FileRequirements,
}

export interface RunCommand {
	classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/RunCommand",
	argv: string[],
}

export interface MakeFileReadOnly {
	classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/MakeFileReadOnly",
	targetPath: FilePath,
}

export type FSAction =
	AppendFile|AssertFileInfo|
	FallbackFSAction|
	LinkFile|MakeDirectory|
	RemoveFile|RenameFile|RunCommand|
	RemoveFileOrDirectory|
	MakeFileReadOnly|
	SerialFSAction|WriteFile;
