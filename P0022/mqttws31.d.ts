declare namespace Paho {
	namespace MQTT {
		type MessagePayloadInit = string|ArrayBuffer|Int8Array|Uint8Array|Int16Array|Uint16Array|Int32Array|Uint32Array|Float32Array|Float64Array;

		class Message {
			destinationName: string;
			payloadString: string;
			payloadBytes: Uint8Array;
			qos: number;
			retained: boolean;

			constructor(payload:MessagePayloadInit);
		}

		interface ConnectonLostObject {
			errorCode : number;
			errorMessage : string;
		}

		interface ConnectOptions<IC=unknown> {
			/**
			 * If the connect has not succeeded within this 
		 	 * number of seconds, it is deemed to have failed.
		 	 * The default is 30 seconds.
			 */
			timeout?: number;
			userName?: string;
			password?: string;
			willMessage?: Message;
			/**
			 * the server disconnects this client if
		 	 * there is no activity for this number of seconds.
		 	 * The default value of 60 seconds is assumed if not set.
			 */
			keepAliveInterval?: number;
			cleanSession?: boolean;
			useSSL?: boolean;
			invocationContext?: IC;
			onSuccess?: (response:{invocationContext:IC, grantedQos:number|number[]}) => void;
			onFailure?: (response:{invocationContext:IC, errorCode:number}) => void;
			/**
			 * either a set of hostnames or fully qualified
		 	 * WebSocket URIs (ws://example.com:1883/mqtt), that are tried in order in place 
		 	 * of the host and port paramater on the construtor. The hosts are tried one at at time in order until
		 	 * one of then succeeds.
			 */
			hosts?: string[];
			/**
			 * If present the set of ports matching the hosts. If hosts contains URIs, this property
		 	 * is not used.
			 */
			ports?: number[];
			mqttVersion?: number;
		}

		interface SubscribeOptions<IC=unknown> {
			qos?: number;
			/** Passed to onSuccess or onFailure callbacks */
			invocationContext?: IC;
			onSuccess?: (response:{invocationContext?:IC}) => void;
			onFailure?: (response:{invocationContext?:IC, errorCode:number, errorMessage:string}) => void;
			/**
			 * determines the number of
		 	 * seconds after which the onFailure calback is called.
		 	 * The presence of a timeout does not prevent the onSuccess
		 	 * callback from being called when the subscribe completes.
			 */
			timeout?: number;
		}

		class Client {
			constructor(url:string, clientId:string);
			constructor(host:string, port:number, clientId:string);
			constructor(host:string, port:number, path:string, clientId:string);
			
			onMessageDelivered : (message:Message) => void | undefined;
			onMessageArrived : (message:Message) => void | undefined;
			onConnectionLost : (response:ConnectonLostObject) => void;
			
			connect<IC>(opts:ConnectOptions<IC>) : void;

			subscribe(filter:string, subscribeOptions?:SubscribeOptions) : void;

			send(message:Message) : void;
		}
	}
}
