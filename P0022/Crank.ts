function decodeText(bytes:Uint8Array) {
	//if( bytes.indexOf(0) != -1 ) {
	//	throw new Error("Encoded text contains NUL bytes, which is not allowed");
	//}
	return new TextDecoder().decode(bytes);
}

export interface Crank {
	typeString: string;
	params: Map<string,string>;
	payload: Uint8Array;
}
const EMPTY_UINT8ARRAY = new Uint8Array(0);
const SPACE_CHARCODE = " ".charCodeAt(0);
export function decodeCrank(packet:Uint8Array) : Crank {
	const spaceIndex = packet.indexOf(SPACE_CHARCODE);
	const payload = spaceIndex == -1 ? EMPTY_UINT8ARRAY : packet.subarray(spaceIndex+1);
	const headerBytes = spaceIndex == -1 ? packet : packet.subarray(0,spaceIndex);
	const header = decodeText(headerBytes);
	const parts = header.split(";");
	if( parts.length == 0 ) {
		throw new Error("Empty crank header");
	}
	const params = new Map<string,string>();
	for( let i=1; i<parts.length; ++i ) {
		const p = parts[i];
		const kv = p.split("=", 2);
		if( kv.length == 1 ) {
			kv.push("true")
		}
		params.set(decodeURIComponent(kv[0]), decodeURIComponent(kv[1]));
	}
	return {
		typeString: decodeURIComponent(parts[0]),
		params,
		payload,
	};
}

export function encodeCrank(crank:Crank) : Uint8Array {
	const headerParts = [
		encodeURIComponent(crank.typeString)
	];
	for( const [k,v] of crank.params ) {
		headerParts.push(`${encodeURIComponent(k)}=${encodeURIComponent(v)}`);
	}
	const header = headerParts.join(";");
	const headerBytes = new TextEncoder().encode(header);;
	if( crank.payload.length == 0 ) {
		return headerBytes;
	}
	const packet = new Uint8Array(headerBytes.length + crank.payload.length + 1);
	packet.set(headerBytes, 0);
	packet[headerBytes.length] = SPACE_CHARCODE;
	packet.set(crank.payload, headerBytes.length+1);
	return packet;
}

interface ValueCodec<V, ENCODED> {
	encode(value:V) : ENCODED;
	decode(data:ENCODED) : V;
}
export const CRANK_CODEC : ValueCodec<Crank, Uint8Array> = {
	encode: encodeCrank,
	decode: decodeCrank,
};
