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

export default readonlify;
