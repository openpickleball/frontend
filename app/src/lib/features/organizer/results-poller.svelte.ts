/**
 * Follows one results file while the backend checks it: `pending`, then `done` or `failed`. The
 * timing, the account and the errors are `Poller`'s.
 */
import type { ResultsFile } from '#lib/domain/index.js';
import { Poller, type PollerPhase } from './poller.svelte.js';
import { getResultsFile } from './services.js';

export type PollerStatus =
	Exclude<PollerPhase, 'following' | 'settled'> | 'pending' | 'done' | 'failed';

/** `read` stands in for `getResultsFile`. */
export type PollerOptions = {
	read?: (code: string) => Promise<ResultsFile>;
};

export class ResultsPoller extends Poller<ResultsFile> {
	readonly code: string;

	constructor(code: string, { read = (file) => getResultsFile(file) }: PollerOptions = {}) {
		super({ read: () => read(code), goesOn: (file) => file.status === 'pending' });
		this.code = code;
	}

	get file(): ResultsFile | null {
		return this.value;
	}

	get status(): PollerStatus {
		if (this.phase === 'following') return 'pending';
		if (this.phase === 'settled') return this.value?.status ?? 'loading';
		return this.phase;
	}
}
