export interface DirectoryEntry {
   /** @longName http://ns.nuke24.net/ContentCouch/name */
   name: string;
   /** @longName http://purl.org/dc/terms/modified */
   modified?: Date;
   /** @longName http://ns.nuke24.net/ContentCouch/target */
   target: Directory|Blob;
}
export interface Directory {
   classRef: "http://ns.nuke24.net/ContentCouch/Directory";
   /** @longName http://ns.nuke24.net/ContentCouch/entries */
   entries: DirectoryEntry[];
}
export interface Blob {
   classRef: "http://ns.nuke24.net/ContentCouch/Blob";
   /** @longName http://bitzi.com/xmlns/2002/01/bz-core#fileLength */
   byteLength: number;
   uri: string;
}
