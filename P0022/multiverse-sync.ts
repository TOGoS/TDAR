import { URI } from 'SGP0019PACKAGES/tdtypes@0.1/synx.ts';
import { Crank, CRANK_CODEC } from './Crank.ts';

interface CommitPost {
	subjectKey: string;
	postType: "commit";
	commitId: URI;
	commitData: Uint8Array;
	stateRef?: URI;
	isLatest?: boolean;
}
interface CommitStateRequest {
	subjectKey: string;
	postType: "commit-state-request";
	commitId: URI;
}

type MultiverseSyncPostTypeName = "commit-state-ref"|"update-commit"|"commit-state-request";
type MultiverseSyncPost = CommitPost|CommitStateRequest;

interface MultiverseSyncChannel {
	post(event:MultiverseSyncPost) : void;
	addEventListener(eventType:"sync-event", callback: (evt:MultiverseSyncPost) => void) : void;
}

type StreamTranslator<I,O> = (this:void, input:I, outputInto:O[]) => void;

interface StreamTranslatorPair<V, ENCODED> {
	encode : StreamTranslator<V, ENCODED>;
	decode : StreamTranslator<ENCODED, V>;
}

//// MQTT specific

/** Compatible with Paho messages */
interface MQTTMessage {
	destinationName : string;
	payloadBytes : Uint8Array;
	retained : boolean;
}

export class MQTTMultiverseEventCodec implements StreamTranslatorPair<MultiverseSyncPost, MQTTMessage> {
	#subjects = new Map<string, {updateChannel:string, latestChannel:string, stateRequestChannel:string}>();
	#channels = new Map<string, {subjectKey:string, channelRole:"update"|"latest"|"state-request"}>();

	addSubject(subjectKey:string, channelPrefix:string) {
		if( this.#subjects.has(subjectKey) ) return;
		const updateChannel = channelPrefix+"/update";
		const latestChannel = channelPrefix+"/latest";
		const stateRequestChannel = channelPrefix+"/state-request";
		this.#subjects.set(subjectKey, {
			updateChannel, latestChannel, stateRequestChannel
		});
		this.#channels.set(updateChannel, {subjectKey, channelRole:"update"});
		this.#channels.set(latestChannel, {subjectKey, channelRole:"latest"});
		this.#channels.set(stateRequestChannel, {subjectKey, channelRole:"state-request"});
	}

	decode(message:MQTTMessage, into:MultiverseSyncPost[]) {
		const channelInfo = this.#channels.get(message.destinationName);
		if( channelInfo == undefined ) return;

		let isLatest : boolean;

		switch( channelInfo.channelRole ) {
		case "latest":
			isLatest = true;
			break;
		default:
			isLatest = false;
		}

		let crank;
		try {
			crank = CRANK_CODEC.decode(message.payloadBytes);
		} catch( err ) {
			console.error("Received invalid crank packet", err);
			return;
		}

		if( crank.typeString == "commit" || crank.typeString == "update" ) {
			const commitId = crank.params.get("id");
			if( commitId == undefined ) {
				console.error("Received commit packet with no ID; ignoring");
				return;
			}
			const stateRef = crank.params.get("state-ref");
			const commitData = crank.payload;

			into.push({
				subjectKey: channelInfo.subjectKey,
				postType: "commit",
				isLatest,
				commitId,
				commitData,
				stateRef,
			});
		} else if( crank.typeString == "state-request" ) {
			const commitId = crank.params.get("commit-id");
			if( commitId == undefined ) {
				console.error("Received state-request packet with no commit ID; ignoring");
				return;
			}
			into.push({
				postType: "commit-state-request",
				subjectKey: channelInfo.subjectKey,
				commitId,
			})
		}

		throw new Error("TODO");
	}

	encode(post:MultiverseSyncPost, into:MQTTMessage[]) {
		const subjectInfo = this.#subjects.get(post.subjectKey);
		if( subjectInfo == undefined ) {
			console.error(`Attempted to encode post for subject ${post.subjectKey}, for which there is no channel registered`);
			return;
		}
		if( post.postType == "commit" ) {
			let retained:boolean = (post.isLatest == true && post.stateRef != undefined); 
			let channel:string = retained ? subjectInfo.latestChannel : subjectInfo.updateChannel;
			const params = new Map();
			params.set("id", post.commitId);
			if( post.stateRef ) {
				params.set("state-ref", post.stateRef);
			}
			const crank:Crank = {
				typeString: "commit",
				params,
				payload: post.commitData,
			}
			into.push({
				destinationName: channel,
				payloadBytes: CRANK_CODEC.encode(crank),
				retained,
			});
		} else if( post.postType == "commit-state-request" ) {
			into.push({
				destinationName: subjectInfo.stateRequestChannel,
				payloadBytes: new TextEncoder().encode(`state-request;commit-id=${post.commitId}`),
				retained: false,
			});
		} else {
			throw new Error(`Invalid post type ${(post as MultiverseSyncPost).postType}`);
		}
	}
}
