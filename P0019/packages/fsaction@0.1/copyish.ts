import {
	FilePath,
	FileURI,
	FSAction,
	WriteFile,
	LinkFile,
	BlobLike1,
} from './actions.ts';

export function filePathToUri(path:FilePath) : FileURI {
	path = path.replaceAll('\\','/');
	if( path.startsWith("//") ) {
		// Oooh a network path
	} else if( path.startsWith("/") ) {
		path = "//" + path;
	} else if( /^[A-Za-z]:\//.exec(path) ) {
		// Presumably a Windows path like "C:/something or other";
		path = "///" + path;
	}
	return `file:${encodeURIComponent(path).replaceAll('%3A',':').replaceAll('%2F','/')}`;
}

export type CopyishMethod = "link"|"copy";

export function copyishAction(sourcePath:FilePath, targetPath:FilePath, methods:CopyishMethod[]) : FSAction {
	const alternatives : FSAction[] = methods.map(meth => {
		if( meth === 'copy' ) {
			return {
				classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/WriteFile",
				sourceExpression: {
					variableName: filePathToUri(sourcePath)
				},
				targetPath,
			} as WriteFile;
		} else if( meth === 'link' ) {
			return {
				classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/LinkFile",
				sourcePath,
				targetPath,
			} as LinkFile;
		} else {
			throw new Error(`Invalid copyish method: '${meth}'`);
		}
	});
	return {
		classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/FallbackFSAction",
		alternatives,
	}
}

export interface CopyishOptions {
	removeExisting?: boolean;
	destFileSystemId?: string;
	copyishMethodAlternatives: CopyishMethod[];
}

/**
 * Create a FSAction to copy the given blob by the first of the
 * opts.copyishMethods that is successful.
 * 
 * If the blob does not have a file path or a filesystem ID,
 * destFileSystemId is undefined, or the blob's filesystem ID doesn't
 * match the destFileSystemId, 'link' cannot be used, and the returned
 * action will an empty alternatives, i.e. one that can only fail.
 */
export function copyishActionForBlob(blob:BlobLike1, targetPath:FilePath, opts:CopyishOptions) : FSAction {
	const actions : FSAction[] = [];
	// TODO: Might need to mkParentDirs lol
	if( opts.removeExisting ) {
		actions.push({
			classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/RemoveFile",
			targetPath,
		});
	}
	if( opts.destFileSystemId && blob.filePath && blob.fileSystemId === opts.destFileSystemId ) {
		actions.push(copyishAction(blob.filePath, targetPath, opts.copyishMethodAlternatives));
	} else {
		actions.push({
			classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/FallbackFSAction",
			goalDescription: `copy ${blob.filePath ?? 'a blob'} to ${targetPath}`,
			alternatives: opts.copyishMethodAlternatives.filter(meth => meth == 'copy').map(() => {
				return {
					classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/WriteFile",
					sourceExpression: {
						classRef: "http://ns.nuke24.net/TOGVM/Expression/LiteralString",
						literalValue: blob
					},
					targetPath,
				} as WriteFile
			})
		});
	}
	return actions.length == 1 ? actions[0] : {
		classRef: "http://ns.nuke24.net/SynthGen2100/FSAction/SerialFSAction",
		components: actions,
	}
}
