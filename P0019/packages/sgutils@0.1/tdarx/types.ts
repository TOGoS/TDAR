export type { FilePath } from 'SGP0019PACKAGES/tdar@0.1/expressions.ts';

export interface Action {
	classRef: string
}

export type ActionRunner = (act:Action) => Promise<void>;

export interface EnvLike {
	get(key: string): string | undefined;
}

export interface ModuleOptions {
	actionRunner: ActionRunner
}
