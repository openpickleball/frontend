/**
 * Follows one results file while the backend checks it. It reads at once, then, while the file
 * is pending, again after 1 s, growing by half each time up to 10 s. It stops on `done` or
 * `failed`, after 5 minutes pending (`stalled`, with Check again), after three network failures
 * in a row, on any other refusal, and on `stop()`. One read at a time, and one timer.
 *
 * The report belongs to the account that asked for it: leaving that account (a sign-out, or
 * another account signing in) stops the poller and clears the report, and an answer that lands
 * after that is dropped.
 */
import { MFA_REQUIRED, isAppError, type AppError } from '#lib/api/index.js';
import type { ResultsFile } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { AccountChanged, getResultsFile } from './services.js';

export type PollerStatus =
	/** Not started, or stopped after the account left. */
	| 'idle'
	/** The first read is on its way, or failed on the network and is being tried again. */
	| 'loading'
	| 'pending'
	| 'done'
	| 'failed'
	/** Still pending after 5 minutes: the poller stopped. */
	| 'stalled'
	| 'not_found'
	/** 403 `mfa_required`: this session needs two-factor. */
	| 'mfa'
	| 'error';

export const FIRST_DELAY_MS = 1000;
export const MAX_DELAY_MS = 10_000;
export const GROWTH = 1.5;
export const PENDING_LIMIT_MS = 5 * 60_000;
export const NETWORK_FAILURES_LIMIT = 3;

export type PollerOptions = {
	read?: (code: string) => Promise<ResultsFile>;
	/** For tests: the clock. Read when used, so fake timers apply. */
	setTimeout?: (run: () => void, ms: number) => ReturnType<typeof globalThis.setTimeout>;
	clearTimeout?: (timer: ReturnType<typeof globalThis.setTimeout>) => void;
	now?: () => number;
};

export class ResultsPoller {
	readonly code: string;
	status = $state<PollerStatus>('idle');
	file = $state<ResultsFile | null>(null);
	error = $state<AppError | null>(null);

	#read: (code: string) => Promise<ResultsFile>;
	#options: PollerOptions;
	#timer: ReturnType<typeof globalThis.setTimeout> | null = null;
	#inFlight = false;
	/** Tells one run from the next, so an answer for a stopped run is dropped. */
	#run = 0;
	#step = 0;
	#startedAt = 0;
	#networkFailures = 0;
	#unsubscribe: (() => void) | null = null;

	constructor(code: string, options: PollerOptions = {}) {
		this.code = code;
		this.#options = options;
		this.#read = options.read ?? ((file) => getResultsFile(file));
	}

	#now(): number {
		return (this.#options.now ?? Date.now)();
	}

	/** Start following the file. Does nothing while a read is on its way. */
	start(): void {
		if (this.#inFlight) return;
		this.#clearTimer();
		this.#run += 1;
		this.#step = 0;
		this.#networkFailures = 0;
		this.#startedAt = this.#now();
		this.error = null;
		if (!this.file) this.status = 'loading';
		this.#unsubscribe ??= session.onLeaveSignedIn(() => this.#leave());
		void this.#tick(this.#run);
	}

	/** Start over after `stalled` or an error: read at once, then 1 s again. */
	checkAgain(): void {
		this.start();
	}

	/** Stop following: no timer, and any read on its way is dropped. */
	stop(): void {
		this.#run += 1;
		this.#inFlight = false;
		this.#clearTimer();
		this.#unsubscribe?.();
		this.#unsubscribe = null;
	}

	#leave(): void {
		this.stop();
		this.file = null;
		this.error = null;
		this.status = 'idle';
	}

	#clearTimer(): void {
		if (this.#timer === null) return;
		(this.#options.clearTimeout ?? globalThis.clearTimeout)(this.#timer);
		this.#timer = null;
	}

	/** Read again after the next delay, cut short so the last read lands at the 5 minute mark. */
	#schedule(run: number): void {
		const delay = Math.min(MAX_DELAY_MS, Math.round(FIRST_DELAY_MS * GROWTH ** this.#step));
		this.#step += 1;
		const left = this.#startedAt + PENDING_LIMIT_MS - this.#now();
		const wait = Math.max(0, Math.min(delay, left));
		this.#timer = (this.#options.setTimeout ?? globalThis.setTimeout)(() => {
			this.#timer = null;
			void this.#tick(run);
		}, wait);
	}

	async #tick(run: number): Promise<void> {
		this.#inFlight = true;
		let file: ResultsFile;
		try {
			file = await this.#read(this.code);
		} catch (error) {
			if (run !== this.#run) return;
			this.#inFlight = false;
			this.#failed(error, run);
			return;
		}
		if (run !== this.#run) return;
		this.#inFlight = false;
		this.#networkFailures = 0;
		this.file = file;
		if (file.status !== 'pending') {
			this.status = file.status;
			this.stop();
			return;
		}
		if (this.#now() - this.#startedAt >= PENDING_LIMIT_MS) {
			this.status = 'stalled';
			this.stop();
			return;
		}
		this.status = 'pending';
		this.#schedule(run);
	}

	#failed(error: unknown, run: number): void {
		if (error instanceof AccountChanged) {
			this.#leave();
			return;
		}
		const appError = isAppError(error) ? error : null;
		if (appError?.kind === 'network') {
			this.#networkFailures += 1;
			if (this.#networkFailures < NETWORK_FAILURES_LIMIT) {
				this.#schedule(run);
				return;
			}
		}
		this.error = appError;
		if (appError?.status === 404) this.status = 'not_found';
		else if (appError?.status === 403 && appError.code === MFA_REQUIRED) this.status = 'mfa';
		else this.status = 'error';
		this.stop();
	}
}
