import { getEnvLazyAsync, doCmd } from './cmdutil.ts';

type FilePath = string;

export async function readonlify(file:FilePath) : Promise<void> {
	try {
		const stat = await Deno.stat(file);
		if( stat.mode != null ) {
			const newMode = stat.mode & 0o333;
			Deno.chmod(file, newMode);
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

const DELETE_READONLY_EXE = getEnvLazyAsync("DELETE_READONLY_EXE");

interface RemoveFileOptions {
	allowAttrChange?: boolean;
}

export async function removeFile(path:string, opts:RemoveFileOptions&Deno.RemoveOptions={}) : Promise<void> {
	const failures : Error[] = [];

	try {
		await Deno.remove(path, opts);
		return;
	} catch( err ) {
		if( err.name == "NotFound" ) return;
		// Otherwise we got an issue, *maybe* a permission denied.  So try a couple more things.
		failures.push(err);
	}

	try {
		const deleteReadonlyExe = await DELETE_READONLY_EXE;
		await doCmd([deleteReadonlyExe, path]);
		await Deno.stat(path).then(
			_stat => Promise.reject(new Error(`${path} was not removed after using \`${DELETE_READONLY_EXE}\` to delete it`)),
			err => {
				if( err.name == "NotFound" ) return;
				return Promise.reject(err);
			});
		return;
	} catch( err ) {
		// Okay that didn't work either.
		failures.push(err);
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
}

export default readonlify;
