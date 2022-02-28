import { Variable, ChangeListenable } from './Variable.ts';

/**
 * Mutable object too provide access to data
 * that can be changed by updates.
 */
export interface Updater<S, U> extends Variable<S> {
	readonly value : S;
	enqueueUpdate(update:U) : void;
}

export interface Updater2<S,U> extends Updater<S,U> {
	/**
	 * A promise that returns once currentState
	 * has been updated to reflact all updates enqueued by
	 * previous calls to enqueueUpdate.
	 */
	readonly updatesAppliedPromise : Promise<void>;
}

export type ChangeListenableUpdater<S,U> = Updater<S,U> & ChangeListenable;
