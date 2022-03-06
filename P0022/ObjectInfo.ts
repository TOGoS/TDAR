export default interface ObjectInfo<T, TID> {
	id: TID;
	serializedValue: Uint8Array,
	value: T;
}
