export interface Commit<S, U, CID> {
	level: number; // at least max(subParent.level) + 1
	sequenceNumber: number; // max(parent.sequenceNumber and/or subParent.sequenceNumber) + 1; might have to be a string or bignum someday?
	
	parentIds: CID[];

	// The value / state wrapped by a commit can be represented
	// in different ways, and if multiple ways are indicated,
	// the result must exactly agree

	// state = merge(parents) + update
	update?: U;
	
	// state = merge(parents) + merge(sub parents)
	subParentIds?: CID[];
	
	// state = this value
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
