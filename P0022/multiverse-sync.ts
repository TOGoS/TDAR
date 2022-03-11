import { URI } from 'SGP0019PACKAGES/tdtypes@0.1/synx.ts';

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

/** Compatible with Paho messages */
interface MQTTMessage {
	destinationName : string;
	payloadBytes : Uint8Array;
	retained : boolean;
}
class MQTTMultiverseEventCodec implements StreamTranslatorPair<MultiverseSyncPost, MQTTMessage> {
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

		

		switch( channelInfo.channelRole ) {
		case "latest":

		}

		throw new Error("TODO");
	}
	encode(post:MultiverseSyncPost, into:MQTTMessage[]) {
		throw new Error("TODO");
	}
}
