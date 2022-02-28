export interface Commit<S, U, CID> {
	level: number; // at least max(subParent.level) + 1
	sequenceNumber: number; // max(parent.sequenceNumber) + 1

	// The value / state wrapped by a commit can be represented
	// in different ways, and if multiple ways are indicated,
	// the result must exactly agree: 
	
	// merge(parents) + update
	parentIds: CID[];
	update?: U;

	// the literal wrapped value
	state?: S;

	// merge(minor parents)
	minorParentIds?: CID[];
}

export interface StateCommit<S,U,CID> extends Commit<S,U,CID> {
	state: S;
}
