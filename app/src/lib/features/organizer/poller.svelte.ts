/**
 * Follows something the backend works on in the background. It reads at once, then, while the work
 * goes on, again after 1 s, growing by half each time up to 10 s. It stops when the work is over,
 * after 5 minutes of it (`stalled`, with Check again), after three network failures in a row, on
 * any other refusal, and on `stop()`. One read at a time, and one timer.
 *
 * What it reads belongs to the account that asked for it: leaving that account (a sign-out, or
 * another account signing in) stops the poller and clears the value, and an answer that lands
 * after that is dropped.
 */
import { MFA_REQUIRED, isAppError, type AppError } from '#lib/api/index.js';
import { session } from '#lib/features/auth/index.js';
import { AccountChanged } from './services.js';

export type PollerPhase =
	/** Not started, or stopped after the account left. */
	| 'idle'
	/**
	 * The first read, or the one after a failure with no work going on, is on its way, or failed on
	 * the network and is being tried again.
	 */
	| 'loading'
	/** The backend is still working on it. */
	| 'following'
	/** The work is over. */
	| 'settled'
	/** Still going on after 5 minutes: the poller stopped. */
	| 'stalled'
	| 'not_found'
	/** 403 `mfa_required`: this session needs two-factor. */
	| 'mfa'
	| 'error';

export const FIRST_DELAY_MS = 1000;
export const MAX_DELAY_MS = 10_000;
export const GROWTH = 1.5;
export const FOLLOW_LIMIT_MS = 5 * 60_000;
export const NETWORK_FAILURES_LIMIT = 3;

/** The timers are the global ones, so fake timers apply. */
export type PollerSource<T> = {
	read: () => Promise<T>;
	/** Whether the backend is still working on it. */
	goesOn: (value: T) => boolean;
	/** Called with each answer that is shown, after the poller has its new state. */
	onread?: (value: T) => void;
	/** Called when it stops because a read failed for good. Not when the account left. */
	onfailed?: () => void;
	/** Called once the account has left and the value is gone. */
	onleave?: () => void;
};

export class Poller<T> {
	phase = $state<PollerPhase>('idle');
	/** The last answer, or null before the first one. */
	value = $state.raw<T | null>(null);
	error = $state<AppError | null>(null);

	#source: PollerSource<T>;
	#timer: ReturnType<typeof setTimeout> | null = null;
	#inFlight = false;
	/** Tells one run from the next, so an answer for a stopped run is dropped. */
	#run = 0;
	#step = 0;
	#startedAt = 0;
	#networkFailures = 0;
	#unsubscribe: (() => void) | null = null;

	constructor(source: PollerSource<T>) {
		this.#source = source;
	}

	/** Start following. Does nothing while a read is on its way. */
	start(): void {
		if (this.#inFlight) return;
		this.#clearTimer();
		this.#run += 1;
		this.#step = 0;
		this.#networkFailures = 0;
		this.#startedAt = Date.now();
		this.error = null;
		// Show that it goes on at once, not the stalled or error state until the answer.
		if (this.value === null) this.phase = 'loading';
		else if (this.#source.goesOn(this.value)) this.phase = 'following';
		else if (this.phase !== 'settled') this.phase = 'loading';
		this.#unsubscribe ??= session.onLeaveSignedIn(() => this.#leave());
		void this.#tick(this.#run);
	}

	/** Start over after `stalled` or an error: read at once, then 1 s again. */
	checkAgain(): void {
		this.start();
	}

	/**
	 * Stop following: no timer, and any read on its way is dropped. The value stays, and so does
	 * the watch for the account leaving, which still clears it. `destroy()` ends that too.
	 */
	stop(): void {
		this.#run += 1;
		this.#inFlight = false;
		this.#clearTimer();
	}

	/** For the page going away: stop, and stop watching the account. */
	destroy(): void {
		this.stop();
		this.#unsubscribe?.();
		this.#unsubscribe = null;
	}

	#leave(): void {
		this.stop();
		this.value = null;
		this.error = null;
		this.phase = 'idle';
		this.#source.onleave?.();
	}

	#clearTimer(): void {
		if (this.#timer === null) return;
		clearTimeout(this.#timer);
		this.#timer = null;
	}

	/** Read again after the next delay, cut short so the last read lands at the 5 minute mark. */
	#schedule(run: number): void {
		const delay = Math.min(MAX_DELAY_MS, Math.round(FIRST_DELAY_MS * GROWTH ** this.#step));
		this.#step += 1;
		const left = this.#startedAt + FOLLOW_LIMIT_MS - Date.now();
		const wait = Math.max(0, Math.min(delay, left));
		this.#timer = setTimeout(() => {
			this.#timer = null;
			void this.#tick(run);
		}, wait);
	}

	async #tick(run: number): Promise<void> {
		this.#inFlight = true;
		let value: T;
		try {
			value = await this.#source.read();
		} catch (error) {
			if (run !== this.#run) return;
			this.#inFlight = false;
			this.#failed(error, run);
			return;
		}
		if (run !== this.#run) return;
		this.#inFlight = false;
		this.#networkFailures = 0;
		this.value = value;
		if (!this.#source.goesOn(value)) {
			this.phase = 'settled';
			this.stop();
		} else if (Date.now() - this.#startedAt >= FOLLOW_LIMIT_MS) {
			this.phase = 'stalled';
			this.stop();
		} else {
			this.phase = 'following';
			this.#schedule(run);
		}
		this.#source.onread?.(value);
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
		if (appError?.status === 404) this.phase = 'not_found';
		else if (appError?.status === 403 && appError.code === MFA_REQUIRED) this.phase = 'mfa';
		else this.phase = 'error';
		this.stop();
		this.#source.onfailed?.();
	}
}
