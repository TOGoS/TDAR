// To make layour easy
// Column per client
// Row per sequence number

interface Rectangle2D<T> {
	minX: T;
	minY: T;
	maxX: T;
	maxY: T;
}
interface Vector2D<T> {
	x: T;
	y: T;
}
type IDLike = string|number;



export type NodeID = IDLike;
export type PortKey = IDLike;

export interface PortID {
	nodeId: NodeID;
	portKey: PortKey;
}
export interface Port {
	position: Vector2D<number>;
}
export interface LayoutNode<T> {
	id: NodeID;
	target: T; // The object modeled
	position: Vector2D<number>;
	bounds: Rectangle2D<number>;
	ports: Map<PortKey, Port>;
}
export interface LayoutEdge {
	port0Id: PortID;
	port1Id: PortID;
}
export interface DebugItem {
	comment: string;
}
export type LayoutItem<T> = LayoutNode<T>|LayoutEdge|DebugItem;

function isLayoutNode<T>(item:LayoutItem<T>) : item is LayoutNode<T> {
	if( (item as Partial<LayoutNode<T>>).id ) return true;
	return false;
}
function isLayoutEdge<T>(item:LayoutItem<T>) : item is LayoutEdge {
	if( (item as Partial<LayoutEdge>).port0Id ) return true;
	return false;
}




import { Fetcher } from './ObjectStore.ts';

export interface GraphableCommit<CID> {
	committerClientId : string;
	sequenceNumber : number;
	parentIds : CID[];
}
export interface ValueAndID<T, TID> {
	value: T;
	id: TID;
}

interface LayoutParams<C, CID> {
	headCommitIds: CID[];
	/** List of known client IDs, so that we can keep columns vertical */
	clientIds: string[];
	createNode(this:void, c:ValueAndID<C,CID>, nodeInfo:{position:Vector2D<number>}): LayoutNode<C>;
	childPortKey: PortKey;
	parentPortKeys: PortKey[];
	cellSize: Vector2D<number>;
	/** Stop generating after hitting this Y position.  Set to infinity for no limit! */
	maxY: number;
}

interface LayoutParams<C, CID> {
	headCommitIds: CID[];
	/** List of known client IDs, so that we can keep columns vertical */
	clientIds: string[];
	createNode(this:void, c:ValueAndID<C,CID>, nodeInfo:{position:Vector2D<number>}): LayoutNode<C>;
	childPortKey: PortKey;
	parentPortKeys: PortKey[];
	cellSize: Vector2D<number>;
	cell0Offset: Vector2D<number>;
	/** Stop generating after hitting this Y position.  Set to infinity for no limit! */
	maxY: number;
}


function compareCommitsForLayout<CID extends IDLike>(a:ValueAndID<GraphableCommit<CID>, CID>, b:ValueAndID<GraphableCommit<CID>, CID>) : number {
	// higher sequence number processed first, since we walk backwards
	if( a.value.sequenceNumber < b.value.sequenceNumber ) return  1;
	if( a.value.sequenceNumber > b.value.sequenceNumber ) return -1;
	if( a.id > b.id ) return 1;
	if( a.id < b.id ) return -1;
	return 0;
}

function fetchInfos<T,TID>(ids:TID[], accessor:Fetcher<T,TID>, into:ValueAndID<T,TID>[]=[]) : Promise<ValueAndID<T,TID>[]> {
	return Promise.all(ids.map(id => accessor.fetch(id))).then( values => {
		for( let i=0; i<ids.length; ++i ) {
			into.push({
				id   :    ids[i],
				value: values[i],
			});
		}
		return into;
	});
}

export async function* generateCommitGraphLayout<C extends GraphableCommit<CID>, CID extends IDLike>(params:LayoutParams<C, CID>, accessor:Fetcher<C, CID>) : AsyncIterable<LayoutItem<C>> {
	const commitQueue : ValueAndID<C, CID>[] = [];
	await fetchInfos(params.headCommitIds, accessor, commitQueue);
	commitQueue.sort(compareCommitsForLayout);

	const clientColumns : Map<string,number> = new Map();
	const nodes = new Map<NodeID,LayoutNode<C>>();

	for( const clientId of params.clientIds ) clientColumns.set(clientId, clientColumns.size);

	function getClientColumn(clientId:string) {
		let col = clientColumns.get(clientId);
		if( col == undefined ) {
			col = clientColumns.size;
			clientColumns.set(clientId, col);
		}
		return col;
	}

	let currentY = params.cell0Offset.y;
	let currentSequenceNumber;
	// Edges to be emitted as soon as 
	const edgeQueue = new Map<CID, LayoutEdge[]>();
	function enqueueEdge(parentCid:CID, edge:LayoutEdge) {
		let queue = edgeQueue.get(parentCid);
		if( queue == undefined ) edgeQueue.set(parentCid, queue = []);
		queue.push(edge);
	}
	function takeEdgesFromQueue(cid:CID) {
		const edges = edgeQueue.get(cid);
		if( edges != undefined ) {
			edgeQueue.delete(cid);
			return edges;
		}
		return [];
	}
	
	let index = 0;
	while( index < commitQueue.length ) {
		currentSequenceNumber = commitQueue[index].value.sequenceNumber;

		yield {
			comment: `currentSequenceNumber:${currentSequenceNumber}, currentY:${currentY}, cellSize.y:${params.cellSize.y}`,
		};

		for( ; index < commitQueue.length && commitQueue[index].value.sequenceNumber == currentSequenceNumber; ++index ) {
			const commitInfo = commitQueue[index];
			const columnIndex = getClientColumn(commitInfo.value.committerClientId);
			const position = {
				x: params.cell0Offset.x + columnIndex * params.cellSize.x + (Math.random()-0.5) * 0.5 * params.cellSize.x,
				y: currentY + (Math.random()-0.5) * 0.5 * params.cellSize.y,
			};
			if( nodes.has(commitInfo.id) ) {
				continue;
			}
			const node = params.createNode(commitInfo, {position});
			nodes.set(node.id, node);
			if( node.id != commitInfo.id ) {
				throw new Error(`Node ID should be same as commit's, but is not! ${node.id} != ${commitInfo.id}`);
			}
			yield {
				comment: `node ${node.id}, at ${JSON.stringify(position)}; client ${commitInfo.value.committerClientId}'s column is ${columnIndex}`,
			};
			yield node;
			for( const edge of takeEdgesFromQueue(commitInfo.id) ) {
				yield(edge);
			}
			await fetchInfos(commitInfo.value.parentIds, accessor, commitQueue);
			commitQueue.sort(compareCommitsForLayout);

			const parentIds = commitInfo.value.parentIds;
			for( let parentIndex=0; parentIndex<parentIds.length; ++parentIndex ) {
				const parentId = parentIds[parentIndex];
				enqueueEdge(parentId, {
					port0Id: {
						nodeId: commitInfo.id,
						portKey: params.parentPortKeys[Math.min(+parentIndex, params.parentPortKeys.length-1)],
					},
					port1Id: {
						nodeId: parentId,
						portKey: params.childPortKey,
					}
				})
			}
		}
		
		currentY += params.cellSize.y;
		
		// No need to grow the queue forever!
		commitQueue.splice(0, index);
		index = 0;
	}
}

interface XMLElement {
	name: string,
	attributes?: {[name:string]: string|number},
	children?: XMLNode[],
}
type XMLNode = XMLElement|string;

function svgTextLines(lines:string[], x0:number, y0:number, textAttrs:Record<string,string|number>) : XMLNode {
	return {
		name: "text",
		attributes: textAttrs,
		children: lines.map((line, index) => ({
			name: "tspan",
			attributes: {
				x: x0,
				y: y0 + 16 * index
			},
			children: [line]
		})),
	};
}

export async function* layoutItemsToSvg<C extends GraphableCommit<CID>, CID extends IDLike>(layoutItems: AsyncIterable<LayoutItem<C>>) : AsyncIterable<XMLNode> {
	function formatItemId(id:IDLike) {
		let str = ""+id;
		if( str.startsWith("urn:sha1:") ) {
			str = str.substring(9,9+10);
		}
		return str;
	}

	const nodeCache = new Map<NodeID, LayoutNode<C>>();
	for await( const item of layoutItems ) {
		//console.log("<!-- a layout item -->");
		if( isLayoutNode(item) ) {
			if( nodeCache.has(item.id) ) {
				throw new Error(`Received duplicate node ${item.id}`);
			}
			//console.log("<!-- a layout node -->");
			nodeCache.set(item.id, item);
			yield {
				name: "rect",
				attributes: {
					x: item.position.x + item.bounds.minX,
					y: item.position.y + item.bounds.minY,
					width: item.bounds.maxX - item.bounds.minX,
					height: item.bounds.maxY - item.bounds.minY,
					style: "fill: silver; stroke: black; stroke-width: 1",
				}
			};
			const textX = item.position.x + item.bounds.minX + 5;
			yield svgTextLines([
				formatItemId(item.id),
				"C:"+item.target.committerClientId,
				"S:"+item.target.sequenceNumber,
			], textX, item.position.y, {
				style: `max-width: ${item.bounds.maxX - textX}px; overflow: hidden`,
			})
		} else if( isLayoutEdge(item) ) {
			let direction : "p-c"|"c-p";
			//let port0Id : PortID, port1Id : PortID;
			// Remember: ports are named by the node on the *other* end of the edge;
			// child's 'parent' port is linked to the child's parent node's 'child' port.
			if( item.port0Id.portKey == "parents" && item.port1Id.portKey == "children" ) {
				direction = "c-p";
			} else if( item.port0Id.portKey == "children" && item.port1Id.portKey == "parents" ) {
				direction = "p-c";
			} else {
				throw new Error(`Weird edge port configuration: ${JSON.stringify(item.port0Id)} - ${JSON.stringify(item.port1Id)}`);
			}

			//console.log("<!-- a layout edge -->");
			const node0 = nodeCache.get(item.port0Id.nodeId);
			if( node0 == undefined ) throw new Error(`Couldn't render edge due to no info for edge.port0.node: ${item.port0Id.nodeId}`);
			const node1 = nodeCache.get(item.port1Id.nodeId);
			if( node1 == undefined ) throw new Error(`Couldn't render edge due to no info for edge.port1.node: ${item.port1Id.nodeId}`);
			const port0 = node0.ports.get(item.port0Id.portKey);
			if( port0 == undefined ) throw new Error(`Couldn't render edge due to no info for edge.port0: ${item.port0Id.nodeId}.ports/${item.port0Id.portKey}`);
			const port1 = node0.ports.get(item.port1Id.portKey);
			if( port1 == undefined ) throw new Error(`Couldn't render edge due to no info for edge.port1: ${item.port1Id.nodeId}.ports/${item.port1Id.portKey}`);
			

			if( (direction == "c-p" && node1.position.y <= node0.position.y) || (direction == "p-c" && node1.position.y >= node0.position.y) ) {
				console.error(`Hm, parent commit (${node1.id}, sn:${node1.target.sequenceNumber}) drawn not below child (${node0.id}, sn:${node0.target.sequenceNumber})!`);
			}

			const colorIndex = Math.round(node0.target.sequenceNumber + node1.target.sequenceNumber + Math.random());
			const colors = [
				"#C88",
				"#B98",
				"#AA8",
				"#9B8",
				"#8C8",
				"#8B9",
				"#8AA",
				"#89B",
				"#88C",
				"#98B",
				"#A8A",
				"#B89",
			];
			const color = colors[colorIndex % colors.length];
			const fatness = 3;
			
			yield {
				// TODO: A nice bezier path would be nicer lmao
				name: "path",
				attributes: {
					d: [
						`M ${node0.position.x + port0.position.x},${node0.position.y + port0.position.y}`,
						`C ${node0.position.x + port0.position.x},${node0.position.y + port0.position.y * 3}`,
						`${node1.position.x + port1.position.x},${node1.position.y + port1.position.y * 3}`,
						`${node1.position.x + port1.position.x},${node1.position.y + port1.position.y}`,
					].join(" "),
					style: `stroke: ${color}; stroke-width: ${fatness}; fill: none;`
				}
			}
			yield {
				name: "circle",
				attributes: {
					"cx": node0.position.x + port0.position.x,
					"cy": node0.position.y + port0.position.y,
					"r": fatness,
					"style": `stroke-width: ${fatness}; stroke: ${color}; fill: black;`
				}
			}
			yield {
				name: "circle",
				attributes: {
					"cx": node1.position.x + port1.position.x,
					"cy": node1.position.y + port1.position.y,
					"r": fatness,
					"style": `stroke-width: ${fatness}; stroke: ${color}; fill: black;`
				}
			}
		} else {
			yield {
				name: "xx-comment", // TODO: Add proper comment XML nodes
				children: [item.comment],
			}
		}
	}
}

interface XMLEmitter {
	openElement(name:string, attrs?:{[k:string]: string|number}, close?:boolean) : Promise<void>;
	closeElement(name:string) : Promise<void>;
	text(t:string, compact?:boolean) : Promise<void>;
	endFile() : Promise<void>;
	emit(item:XMLNode) : Promise<void>;
}

export async function generateSvgForCommitGraph<C extends GraphableCommit<CID>, CID extends IDLike>(
	params:LayoutParams<C, CID>,
	accessor:Fetcher<C, CID>,
	xmlEmitter:XMLEmitter
) : Promise<void> {
	// TODO: Get width, height, scale from params
	const width = 768;
	const height = 2048;
	const bounds = {
		minX: 0,
		minY: 0,
		maxX: width,
		maxY: height,
	}

	await xmlEmitter.openElement("svg", {
		"xmlns": "http://www.w3.org/2000/svg",
		"xmlns:xlink": "http://www.w3.org/1999/xlink",
		"width": `${width}`,
		"height": `${height}`,
		"viewBox": `${bounds.minX} ${bounds.minY} ${bounds.maxX - bounds.minX} ${bounds.maxY - bounds.minY}`,
		"style": "background: darkblue; overflow: scroll",
	})
	//console.log("<!-- time to emit the items! -->");
	for await( const item of layoutItemsToSvg(generateCommitGraphLayout(params, accessor)) ) {
		//console.log("<!-- an item -->");
		await xmlEmitter.emit(item);
	}
	//console.log("<!-- that's all the items -->");
	await xmlEmitter.closeElement("svg");
}
