export interface OpenEntry {
	type: "OpenEntry";
	// Name of file within archive
	// Should never start with './' or '/'!
	// If the archive only contains a single root file, this will be empty string.
	name: string;
}
export interface EntryData {
	type: "EntryData";
	data: Uint8Array;
}
export type ArchiveStreamItem = OpenEntry|EntryData;

export default interface Archive {
	stream(buffer?:Uint8Array) : AsyncIterable<ArchiveStreamItem>;
}
