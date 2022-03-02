export interface Commit<S, U, CID> {
	level: number; // at least max(subParent.level) + 1
	sequenceNumber: number; // max(parent.sequenceNumber) + 1
	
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