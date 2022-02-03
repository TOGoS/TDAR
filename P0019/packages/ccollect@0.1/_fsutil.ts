export async function fileExists(filePath: string): Promise<boolean> {
	try {
		await Deno.lstat(filePath);
		return true;
	} catch( err ) {
		if( err.name == "NotFound" ) return false;
		throw err;
	}
}
