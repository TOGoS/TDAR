export interface Commit<S, U, CID> {
	level: number;
	sequenceNumber: number; // max(parent.sequenceNumber) + 1; might have to be a string or bignum someday?
	parentIds: CID[];
	update?: U;
	state?: S;
}

export interface StateCommit<S,U,CID> extends Commit<S,U,CID> {
	state: S;
}

export interface UpdateCommit<S,U,CID> extends Commit<S,U,CID> {
	update: U;
}

export function isCommit<S, U, CID>(v:unknown) : v is Commit<S,U,CID> {
	if( typeof(v) != 'object' ) return false;
	if( v == undefined ) return false;
	const possibleCommit : Partial<Commit<S,U,CID>> = v;
	if( typeof(possibleCommit.level) != 'number' ) return false;
	if( typeof(possibleCommit.sequenceNumber) != 'number' ) return false;
	if( !Array.isArray(possibleCommit.parentIds) ) return false;

	// If it has all that, we're probably not accidentally treating something else as a commit.
	return true;
}
