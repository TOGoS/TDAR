import { doCmd } from './cmdutil.ts';

type FilePath = string;

export async function readonlify(file:FilePath) : Promise<void> {
	try {
		const stat = await Deno.stat(file);
		if( stat.mode != null ) {
			// Strip write bits from every class (~0o222), NOT ~0o444:
			// the old 0o333 mask cleared the EXECUTE bits and left the
			// owner's write permission intact -- a bug invisible on
			// Windows, where attrib +R did the real work afterward.
			const newMode = stat.mode & ~0o222;
			await Deno.chmod(file, newMode);
			if( Deno.build.os != "windows" ) return;
		}
	} catch( _ ) {
		// Okay that didn't work; try the next thing.
	}

	const proc = Deno.run({
		cmd: ["attrib", "+R", file]
	});
	const status = await proc.status();
	proc.close();
	if( status.success ) {
		return;
	}

	throw new Error(`Unable to make ${file} read-only by Deno.chmod or using \`attrib +r\``);
}

//const DELETE_READONLY_EXE = getEnvLazyAsync("DELETE_READONLY_EXE");

interface RemoveFileOptions {
	// e.g. to clear the readonly bit when trying to remove a file.
	// only set to true if you're sure this file isn't shared.
	allowAttrChange?: boolean;
}

interface EnvLike {
	get(key: string): string | undefined;
}

export function makeFileRemovalFunction(env:EnvLike) : (path:FilePath, opts?:RemoveFileOptions&Deno.RemoveOptions) => Promise<void> {
	return async (path:FilePath, opts:RemoveFileOptions&Deno.RemoveOptions={}) => {
		const failures : Error[] = [];
		
		try {
			await Deno.remove(path, opts);
			return;
		} catch( err ) {
			if( err.name == "NotFound" ) return;
			// Otherwise we got an issue, *maybe* a permission denied.  So try a couple more things.
			failures.push(err);
		}
		
		const deleteReadonlyExe = env.get("DELETE_READONLY_EXE");
		if( deleteReadonlyExe ) {
			try {
				await doCmd([deleteReadonlyExe, path]);
				await Deno.stat(path).then(
					_stat => Promise.reject(new Error(`${path} was not removed after using \`${deleteReadonlyExe}\` to delete it`)),
					err => {
						if( err.name == "NotFound" ) return;
						return Promise.reject(err);
					});
				return;
			} catch( err ) {
				// Okay that didn't work either.
				failures.push(err);
			}
		}
		
		if( opts.allowAttrChange ) {
			try {
				await doCmd(["attrib", "-R", path]);
				await Deno.remove(path);
				return;
			} catch( err ) {
				failures.push(err);
			}
		} else {
			failures.push(new Error("opts.allowAttrChange is not set, so I won't \`attrib -R\` the file"));
		}
		
		return Promise.reject(failures.length == 1 ? failures[0] : new Error(`Failed to remove ${path}:\n` + failures.map(m => "- " + m.message.replaceAll("\n","\n  ")).join("\n")));
	};
}

function identity<V>(v:V) : () => V { return () => v };
function memoize<V>(calculate:() => V) : () => V {
	let thunk : () => V = () => (thunk = calculate = identity(calculate()))();
	return () => thunk();
}

export const getDefaultFileRemovalFunction = memoize(() => {
	return makeFileRemovalFunction(Deno.env);
});

export function removeFile(path:string, opts:RemoveFileOptions&Deno.RemoveOptions={}) : Promise<void> {
	return getDefaultFileRemovalFunction()(path, opts);
}

export default readonlify;
