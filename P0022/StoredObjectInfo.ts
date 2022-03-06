export default interface StoredObjectInfo<T, TID> {
	id: TID;
	serializedValue: Uint8Array,
	value: T;
}
