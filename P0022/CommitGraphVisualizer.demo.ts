import { PortKey, Port, GraphableCommit, ValueAndID, generateSvgForCommitGraph } from './CommitGraphVisualizer.ts';

import type { URI } from 'SGP0019PACKAGES/tdtypes@0.1/synx.ts';

function pickOne<T>(list:T[]) : T {
	return list[Math.floor(Math.random()*list.length)];
}

import { MemoryDatastore } from 'SGP0019PACKAGES/tdccu@0.1/MemoryDatastore.ts';
import { SerializingObjectStore, JSO, STANDARD_JSON_FILE_CODEC, HASHMARK_POSTFIXER } from './SerializingObjectStore.ts';

const datastore = new MemoryDatastore();
const objectStore = new SerializingObjectStore<JSO, URI>(
	STANDARD_JSON_FILE_CODEC, datastore, HASHMARK_POSTFIXER
);

type CID = URI;

interface CommitWithParentsAndSequenceNumber<CID> {
	parentIds: CID[];
	sequenceNumber: number;
}

type DemoCommit = CommitWithParentsAndSequenceNumber<CID> & GraphableCommit<CID>;

function createCommit<C extends CommitWithParentsAndSequenceNumber<CID>>(commitInit:Omit<C, "sequenceNumber">) : Promise<ValueAndID<C, CID>> {
	return Promise.all(commitInit.parentIds.map(id => objectStore.fetch(id))).then((parents : C[]) => {
		let sequenceNumber = 1;
		// parents.reduce gave me trouble, so:
		for( const parent of parents ) {
			sequenceNumber = Math.max(sequenceNumber, parent.sequenceNumber+1);
		}
		//console.log(`Creating a commit; parents:`, parents);
		//console.log(`Creating a commit with sequence number: ${sequenceNumber} (${parents.length == 0 ? 'no parents' : `parents': ${parents.map(p => p.sequenceNumber).join(', ')}`})`);
		const commit : C = {
			...commitInit,
			sequenceNumber,
		} as C; // Don't quite understand the type error I'm getting here
		return objectStore.storeReturningInfo<C>(commit);
	});
}

async function generateTree(commitCount:number, minParentCount:number, maxParentCount:number, clientIds:string[], pickFrom:"beginning"|"end"|"random") : Promise<{
	allCommitIds: CID[],
	headCommitId: CID,
	expectedHeadState: number,
}> {
	const commitIds : CID[] = [];
	function pick<T>(count:number, from:T[]) {
		if( from.length < count ) return from;
		if( pickFrom == "beginning" ) {
			return from.slice(0, count);
		} else if( pickFrom == "end" ) {
			return from.slice(from.length-count);
		} else {
			const shuffled = [...from].sort((_a,_b) => Math.random()-0.5);
			return shuffled.slice(0, count);
		}
	}
	let total = 0;
	let nextUpdate = 12;
	const nonParents = new Set<URI>();
	for( let i=0; i<commitCount; ++i ) {
		const update = nextUpdate++; // Avoid duplicate commits
		const parentIds = pick(Math.floor(minParentCount + Math.random()*(maxParentCount-minParentCount)), commitIds);
		const commitInfo = await createCommit<DemoCommit>({
			committerClientId: pickOne(clientIds),
			parentIds,
		});
		const commitId = commitInfo.id;
		//console.log(`commits[${commitIds.length}] = ${commitId} with parents: ${parentIds.join(', ')}`);
		commitIds.push(commitId);
		for( const parentId of parentIds ) nonParents.delete(parentId);
		nonParents.add(commitId);
		total += update;
	}
	const finalCommitInfo = await createCommit<DemoCommit>({
		committerClientId: pickOne(clientIds),
		parentIds: [...nonParents],
	});
	return {
		allCommitIds: commitIds,
		headCommitId: finalCommitInfo.id,
		expectedHeadState: total,
	}
}

import { PrettyXMLEmitter } from 'SGP0019PACKAGES/sgutils@0.1/PrettyXMLEmitter.ts';

if( import.meta.main ) {
	const clientIds = ["Joe","Jack","Jim"];
	const treeInfo = await generateTree(30, 0, 3, clientIds, 'random');
	//console.log("Commit graph:", treeInfo);

	const NODE_BOUNDS = {
		minX: -32,
		maxX: +88,
		minY: -16,
		maxY: +48,
	};
	const THE_PORTS = new Map<PortKey,Port>();
	THE_PORTS.set("children", {
		position: { x: 0, y: NODE_BOUNDS.minY },
	})
	THE_PORTS.set("parents", {
		position: { x: 0, y: NODE_BOUNDS.maxY },
	}) // maybe have first parent have its own port for cool looks

	const stdout = Deno.stdout;

	const xmlEmitter = new PrettyXMLEmitter(str => {
		return stdout.write(new TextEncoder().encode(str)).then(() => undefined);
	}, {
		pretty: true,
	});

	generateSvgForCommitGraph({
		cellSize: {x: 256, y: 128 },
		cell0Offset: {x: 64, y: 64},
		childPortKey: "children",
		parentPortKeys: ["parents"],
		clientIds,
		createNode: (commitInfo, nodeInfo) => {
			return {
				bounds: NODE_BOUNDS,
				id: commitInfo.id,
				ports: THE_PORTS,
				position: nodeInfo.position,
				target: commitInfo.value,
			}
		},
		headCommitIds: [treeInfo.headCommitId],
		maxY: 768,
	}, objectStore, xmlEmitter);
}
