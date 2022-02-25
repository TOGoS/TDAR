// Uggghh okay what do we need
// World has objects with attributes
// Attribute values can be:
// - number
// - string
// - another object (by reference)
// - other 'simple' value, such as a vector or tuple
// An object can also be a keyed set.

type ClientID = string;
type WorldEventID = string; // URI of form "urn:bitprint:...#" or similar

type WorldObjectID = string; // Probably a urn:uuid:...
type WorldObjectRef = {"@id": WorldObjectID};
//type Vector2D<T> = {x: T, Y: T};
//type Vector3D<T> = {x: T, Y: T};
//type Vectorish<T> = Vector2D<T>|Vector3D<T>;
type SimpleValue = string|number; //|Vectorish<number>;
type WorldObjectAttributeKey = string; // `elements/${elementKey}` to represent collections
type WorldObjectAttributeValue = SimpleValue|WorldObjectRef;
type ComplexWorldObjectState = Record<WorldObjectAttributeKey,WorldObjectAttributeValue>;
type WorldObjectState = SimpleValue|ComplexWorldObjectState;
type WorldObjectUpdate = SimpleValue|Record<WorldObjectAttributeKey,WorldObjectAttributeValue|null>
type WorldUpdate = Record<WorldObjectID, WorldObjectUpdate>;
type WorldState = Record<WorldObjectID, WorldObjectState>;
type WorldStateSerializationID = string; // Also a urn:bitprint:...#

type ElementKey = string;

interface WorldEvent {
	authorId: ClientID; // Client ID
	parentEventIds: WorldEventID[]; // IDs of events that are causally before this one
	updates?: WorldUpdate;
	/** Additions to element sets */
	//additions?: Record<WorldObjectID, Record<ElementKey, WorldObjectAttributeValue>>;
	/** Removals from element sets */
	//removals?: Record<WorldObjectID, ElementKey[]>;

	/**
	 * The final complete state of the world, taking parents and updates into account.
	 * These should be inserted occasionally so that user agents don't need to replay
	 * the entire chain of events to catch up with the current state.
	 */
	state?: WorldState | {"@id": WorldStateSerializationID};
}

const INITIAL_EVENT : WorldEvent = {
	authorId: "urn:uuid:f7fb616e-4527-456d-bd90-63d77d7ff745",
	parentEventIds: [],
	state: {},
}

type SerializedWorldEvent = Uint8Array;

function serializeWorldEvent(evt:WorldEvent) : SerializedWorldEvent {
	// TODO: Canonicalize!  Put keys in UTF-8 order I suppose.  Maybe it's not important.
	return new TextEncoder().encode(JSON.stringify(evt));
}

import { HashAlgorithm, SHA1_ALGORITHM, BITPRINT_ALGORITHM } from 'SGP0019PACKAGES/tdccu@0.1/hash.ts';

function identifyWorldEvent(evtData:SerializedWorldEvent) : WorldEventID {
	const hasher = BITPRINT_ALGORITHM.createHasher();
	hasher.update(evtData);
	return BITPRINT_ALGORITHM.getUrn(new Uint8Array(hasher.digest()));
}

function updateObject(oldValue:WorldObjectState|undefined, update:WorldObjectUpdate, ) {
	if( typeof update == 'object' && typeof oldValue == 'object' ) {
		// Merge them!
		const updatedValue = {...oldValue};
		for( const attrKey in update ) {
			const attrValue = update[attrKey];
			if( attrValue == null ) {
				delete updatedValue[attrKey];
			}
		}
		return updatedValue;
	} else {
		return update;
	}
}

function applyUpdate(state:WorldState, update:WorldUpdate) : WorldState {
	const updatedObjects : Record<WorldObjectID, WorldObjectState> = {};
	for( const objId in update ) {
		const oldValue = state[objId];
		const newValue = update[objId];
		if( typeof newValue == 'object' && typeof oldValue == 'object' ) {
			// Merge them!
			const updatedValue = {...oldValue};
			for( const attrKey in newValue ) {
				const attrValue = newValue[attrKey];
				if( attrValue == null ) {
					delete updatedValue[attrKey];
				}
			}
			updatedObjects[objId] = updatedValue;
		} else {
			updatedObjects[objId] = {};
		}
	}
	// TODO
	throw new Error("Not implemented yet lmao");
}
