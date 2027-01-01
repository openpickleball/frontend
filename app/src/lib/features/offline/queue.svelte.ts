import { SvelteMap } from 'svelte/reactivity';
import { askCap, askNow, withNamed, type Match, type MatchCode } from '#lib/domain/index.js';
import { accountKey } from './account.js';
import { AGAIN_MESSAGE } from './copy.js';
import { sendQueued, type SendOutcome } from './send.js';
import { indexedDbStore, type QueueStore } from './store.js';
import type { MatchBody, Problem, QueuedMatch } from './types.js';

/**
 * Why the waiting matches are still waiting, after the last try.
 * - `idle`: nothing has stopped them. They go on the next send.
 * - `offline`: the device says that it has no connection.
 * - `signin`: the backend answered 401. They go once the player signs in again.
 * - `mfa`: the backend answered 403 `mfa_required`. They go once the session passes two-factor.
 * - `agreements`: the backend answered 403 `agreements_required`. They go once the player accepts
 *   the updated terms.
 * - `retry`: there was no answer though the device says it is online, as on a weak connection, or the
 *   server failed or was busy. They go on the next try, which comes by itself (frontend#1060).
 */
export type WaitReason = 'idle' | 'offline' | 'signin' | 'mfa' | 'agreements' | 'retry';

/** One match that left the queue because the backend has it. */
export type SentMatch = {
	/** The match's code, when known. */
	code: MatchCode | null;
	/** The match as the backend returned it, for a match cache. Null when it could not be read. */
	match: Match | null;
};

export type QueueDeps = {
	store: QueueStore;
	/**
	 * Send one match. `stillMine` says whether the account it belongs to is still the one shown here
	 * and the one this tab has signed in.
	 */
	send: (body: MatchBody, options: { stillMine: () => boolean }) => Promise<SendOutcome>;
	accountKey: (email: string) => Promise<string>;
	/** What the browser says about the connection. */
	online: () => boolean;
	/** Is the page on the screen? Nothing is tried again by itself while it isn't. */
	visible: () => boolean;
	newId: () => string;
	now: () => Date;
	/**
	 * Run `work` unless another tab is already sending. The default uses the Web Locks API where
	 * the browser has it, and runs `work` without a lock otherwise. Resolves to `false` when
	 * another tab held the lock and `work` did not run, so the queue tries again soon.
	 */
	exclusive: (work: () => Promise<void>) => Promise<boolean | void>;
};

/** A queued match older than this is deleted. See `plans/offline-match-queue/plan.md`. */
export const MAX_QUEUE_AGE_DAYS = 30;

export type NewQueuedMatch = { own: string; body: MatchBody; form: unknown };

/** How long to wait before trying again when another tab held the send lock. */
export const LOCK_RETRY_MS = 2000;

/** How long to wait before the first try by itself after a failed send. Each next wait is double. */
export const RETRY_FIRST_MS = 5000;
/** The longest wait between two tries by itself. */
export const RETRY_MAX_MS = 60_000;

const LOCK_NAME = 'open-offline-queue';

async function webLock(work: () => Promise<void>): Promise<boolean> {
	const locks = typeof navigator === 'undefined' ? undefined : navigator.locks;
	if (!locks) {
		await work();
		return true;
	}
	return locks.request(LOCK_NAME, { ifAvailable: true }, async (lock) => {
		if (!lock) return false;
		await work();
		return true;
	});
}

/** Are these the same codes, in the same order? No list is an empty one. */
const sameCodes = (a: readonly string[] = [], b: readonly string[] = []) =>
	a.length === b.length && a.every((code, index) => code === b[index]);

/** A copy without Svelte's state proxy, safe to hand to IndexedDB. */
const plain = <T>(value: T): T => JSON.parse(JSON.stringify(value));

/**
 * The matches recorded on this device that the backend doesn't have yet, for the signed-in
 * account only (see `plans/offline-match-queue/plan.md`).
 *
 * `setAccount(email)` picks whose queue this is, reads it and sends it. Pass null when nobody is
 * signed in: the queue then shows and sends nothing. Each match is sent oldest first, one at a
 * time. A match leaves the device only when the backend has it, when the player deletes it
 * (`remove`, `deleteGone`), when they say it is a match already there (`sameMatch`), or on sign out
 * or account deletion (`forgetEmail`, `forget`). A match the backend refused stays, with its
 * `problem`, until the player fixes or deletes it. So does one whose teams already have a match that
 * day, until the player says whether they played again (`playedAgain`), and one whose earlier
 * matches were voided since, until the player records it (`recordGone`) or deletes it.
 */
export class OfflineQueue {
	/** This account's matches, oldest first: waiting, asking and refused ones. */
	items = $state<QueuedMatch[]>([]);
	/** Why the waiting matches are still waiting. */
	reason = $state<WaitReason>('idle');
	/** How many of this account's matches were deleted for age and the player hasn't been told. */
	expired = $state(0);
	/** True while a send is under way. */
	sending = $state(false);
	/** What the browser says about the connection. Kept current by `start()`. */
	online = $state(true);
	/**
	 * The matches the backend took while this account was shown, by their id in the queue, with each
	 * match's code when known. In memory only. A page follows its match here (frontend#936): a match
	 * that is just not in `items` may have been deleted, so that alone never means it was sent.
	 */
	readonly sent = new SvelteMap<string, MatchCode | null>();

	#deps: QueueDeps;
	#account: string | null = null;
	/** The email `#account` was made from, in memory only, so `forgetEmail` can match it at once. */
	#email: string | null = null;
	/** Bumped on every account change, so a late answer never lands in another account's queue. */
	#run = 0;
	#flushing: Promise<void> | null = null;
	#purging: Promise<void> | null = null;
	/** Set when a match was added during a send, so one more send picks it up. */
	#again = false;
	/** Set when the last try found another tab holding the send lock. */
	#lockBusy = false;
	#retryTimer: ReturnType<typeof setTimeout> | null = null;
	/** How many tries by itself were planned since the last thing that changed. */
	#tries = 0;
	/** True from `start()` until its stop: only then does a failed send try again by itself. */
	#started = false;
	/** True while `#flush` runs. */
	#trying = false;
	/**
	 * Set for a try by itself. It doesn't show as `sending`: the notice is a live region, and a screen
	 * reader would say each try.
	 */
	#quiet = false;
	#checkAccount: ((email: string) => boolean) | null = null;
	/** The questions a read found all gone, so a read that is behind can't mark one twice. */
	#foundGone: string[] = [];
	#listeners: ((sent: SentMatch[]) => void)[] = [];

	constructor(deps: QueueDeps) {
		this.#deps = deps;
		this.online = deps.online();
	}

	/** The matches waiting to be sent. */
	get waiting(): QueuedMatch[] {
		return this.items.filter((item) => item.problem === null);
	}

	/** The matches the backend refused, for the player to fix or delete. */
	get refused(): QueuedMatch[] {
		return this.items.filter((item) => item.problem !== null && item.problem.kind !== 'again');
	}

	/** The matches that need an answer first: did the same teams play again? */
	get asking(): QueuedMatch[] {
		return this.items.filter((item) => item.problem?.kind === 'again');
	}

	/** Every match on this device the backend doesn't have. */
	get unsent(): number {
		return this.items.length;
	}

	/** Whose queue to show and send. Reads it, then sends it. */
	async setAccount(email: string | null): Promise<void> {
		const run = ++this.#run;
		const account = email ? await this.#deps.accountKey(email) : null;
		if (run !== this.#run) return;
		if (account === this.#account) return;
		this.#stopRetrying();
		this.#account = account;
		this.#email = account ? email : null;
		this.items = [];
		this.sent.clear();
		this.reason = 'idle';
		this.expired = 0;
		if (!account) return;
		await this.purgeExpired();
		if (run !== this.#run) return;
		await this.#reload(run);
		await this.#loadExpired(run);
		if (run !== this.#run) return;
		// A send for the account before this one may still be running. Ask it for one more pass,
		// or it ends and leaves this account's matches waiting.
		if (this.#flushing) this.#again = true;
		await this.flush();
	}

	/**
	 * Keep a match to send later, then try to send it. Rejects when nobody is signed in or the
	 * device can't store it, so the caller can say the match was not saved.
	 */
	async add({ own, body, form }: NewQueuedMatch): Promise<QueuedMatch> {
		const account = this.#account;
		if (!account) throw new Error('Nobody is signed in.');
		const item: QueuedMatch = {
			id: this.#deps.newId(),
			account,
			own,
			body: plain(body),
			form: plain(form ?? null),
			queuedAt: this.#deps.now().toISOString(),
			problem: null
		};
		await this.#deps.store.put(item);
		if (account === this.#account) this.items = [...this.items, item];
		this.#readOnline();
		this.#sendSoon();
		return item;
	}

	/** Send every waiting match, oldest first. Stops at the first one that must wait. */
	flush(): Promise<void> {
		this.#quiet = false;
		// A try by itself may be under way. Somebody asked for this one, so show it.
		if (this.#trying && this.#account) this.sending = true;
		return this.#startFlush();
	}

	#startFlush(): Promise<void> {
		this.#flushing ??= (async () => {
			this.#clearTimer();
			try {
				do {
					this.#again = false;
					await this.#flush();
				} while (this.#again && this.reason === 'idle');
			} finally {
				this.#flushing = null;
			}
			this.#planNext();
		})();
		return this.#flushing;
	}

	/** Plan the next try, when one could help. */
	#planNext(): void {
		const waits = this.#account !== null && this.waiting.length > 0;
		// Another tab held the lock, and it may have read its list before this tab added a
		// match. Try again once the lock is likely free.
		if (waits && this.#lockBusy) {
			this.#tryIn(LOCK_RETRY_MS, () => true);
			return;
		}
		if (!waits || this.reason !== 'retry') {
			this.#tries = 0;
			return;
		}
		// Coming back to the screen sends, so a hidden page needs no timer.
		if (!this.#started || !this.#deps.visible()) return;
		const wait = Math.min(RETRY_FIRST_MS * 2 ** this.#tries, RETRY_MAX_MS);
		this.#tries++;
		this.#tryIn(wait, () => this.reason === 'retry' && this.#deps.visible());
	}

	/** Try by itself after `wait`, if `still` holds by then. */
	#tryIn(wait: number, still: () => boolean): void {
		this.#clearTimer();
		this.#retryTimer = setTimeout(() => {
			this.#retryTimer = null;
			if (this.#flushing || this.waiting.length === 0 || !still()) return;
			this.#quiet = true;
			void this.#startFlush();
		}, wait);
	}

	#clearTimer(): void {
		if (this.#retryTimer) clearTimeout(this.#retryTimer);
		this.#retryTimer = null;
	}

	#stopRetrying(): void {
		this.#clearTimer();
		this.#tries = 0;
	}

	/** Read what the browser says about the connection. Only that makes the reason `offline`. */
	#readOnline(): void {
		this.online = this.#deps.online();
		if (!this.online) this.reason = 'offline';
		else if (this.reason === 'offline') this.reason = 'idle';
	}

	async #flush(): Promise<void> {
		const account = this.#account;
		const run = this.#run;
		const email = this.#email;
		if (!account || !email) return;
		const stillMine = () => run === this.#run && (this.#checkAccount?.(email) ?? true);
		this.#trying = true;
		if (!this.#quiet) this.sending = true;
		const sent: SentMatch[] = [];
		this.#lockBusy = false;
		try {
			const ran = await this.#deps.exclusive(async () => {
				// Another tab may have sent some since this one read them.
				await this.#reload(run);
				for (const item of this.waiting) {
					if (run !== this.#run) return;
					if (this.sent.has(item.id)) {
						// The backend has it, but the device failed to delete it. Never send it again.
						await this.#deps.store.remove(item.id);
						if (run !== this.#run) return;
						this.items = this.items.filter((i) => i.id !== item.id);
						sent.push({ code: this.sent.get(item.id) ?? null, match: null });
						continue;
					}
					this.#readOnline();
					if (!this.online) return;
					const outcome = await this.#deps.send(item.body, { stillMine });
					const done = await this.#settle(item, outcome, run);
					if (done) sent.push(done);
					if (
						outcome.kind === 'stopped' ||
						outcome.kind === 'signin' ||
						outcome.kind === 'mfa' ||
						outcome.kind === 'agreements' ||
						outcome.kind === 'retry'
					) {
						return;
					}
				}
				if (run === this.#run) this.reason = 'idle';
			});
			if (ran === false) this.#lockBusy = true;
		} catch {
			// The store failed. What is stored is still there for the next try.
			if (run === this.#run) this.reason = 'retry';
		} finally {
			this.#trying = false;
			if (run === this.#run) this.sending = false;
		}
		// Tell listeners only while this account is still the one shown: a match sent for an
		// account that is gone is not news to the next one, and its link would not open.
		if (run === this.#run && sent.length > 0)
			for (const listener of this.#listeners) listener(sent);
	}

	/** Act on one answer. Returns the match when it left the queue because the backend has it. */
	async #settle(item: QueuedMatch, outcome: SendOutcome, run: number): Promise<SentMatch | null> {
		const current = run === this.#run;
		switch (outcome.kind) {
			case 'sent': {
				// The backend has it, whoever is signed in now. Say so before the delete, so a read of the
				// store never shows it as gone for no reason.
				if (current) {
					this.sent.set(item.id, outcome.match?.code ?? null);
					this.#tries = 0;
				}
				await this.#deps.store.remove(item.id);
				if (current) this.items = this.items.filter((i) => i.id !== item.id);
				return { code: outcome.match?.code ?? null, match: outcome.match };
			}
			case 'ask':
			case 'refused': {
				// Only into the queue it came from: a sign out may have deleted it meanwhile.
				if (!current) return null;
				const problem: Problem =
					outcome.kind === 'refused'
						? outcome.problem
						: {
								kind: 'again',
								message: AGAIN_MESSAGE,
								fields: {},
								earlier: outcome.earlier
									.map((match) => match.code)
									.slice(0, askCap((item.body.separate_from ?? []) as MatchCode[]))
							};
				// The answer is about the match as it was sent. Another tab may have deleted it, or
				// answered for it, since.
				await this.#deps.store.update(item.id, (stored) =>
					stored &&
					stored.account === item.account &&
					stored.problem === null &&
					sameCodes(stored.body.separate_from, item.body.separate_from)
						? { ...stored, problem }
						: null
				);
				await this.#reload(run);
				return null;
			}
			case 'stopped':
				// The account change already decided whether the match stays on the device. With no change
				// here yet, such as when the account changed back meanwhile, try again later.
				if (current) this.reason = 'retry';
				return null;
			case 'signin':
				if (current) this.reason = 'signin';
				return null;
			case 'mfa':
				if (current) this.reason = 'mfa';
				return null;
			case 'agreements':
				if (current) this.reason = 'agreements';
				return null;
			case 'retry':
				if (current) {
					this.reason = 'retry';
					this.#readOnline();
				}
				return null;
		}
	}

	/**
	 * The player said the same teams played again: name the matches they were `shown`, and send it.
	 * The longer list is stored before it is sent, so every later send has the same one. Resolves to
	 * false, with nothing changed, when the match doesn't ask about those any more, such as after an
	 * answer in another tab. Rejects when the device can't store the answer: the match still asks then.
	 */
	async playedAgain(id: string, shown: readonly MatchCode[]): Promise<boolean> {
		const answered = await this.#answer(id, shown, false, (stored) => {
			const named = (stored.body.separate_from ?? []) as MatchCode[];
			const body = { ...stored.body, separate_from: withNamed(named, shown) };
			return { ...stored, body, problem: null };
		});
		if (answered) this.#sendSoon();
		return answered;
	}

	/**
	 * The player said it is one of the matches they were `shown`: delete it from this device.
	 * Resolves to false, and rejects, as `playedAgain` does.
	 */
	sameMatch(id: string, shown: readonly MatchCode[]): Promise<boolean> {
		return this.#answer(id, shown, false, () => 'remove');
	}

	/**
	 * A question was about the matches `shown`, and a read found `there`: every report of these teams
	 * that day that the match doesn't name yet, in the API's order (newest first) after a stable sort
	 * that puts the same scores first. The question follows what OPEN has now (`askNow`): the ones
	 * left, or what was found when it holds a report the question didn't show, such as the new match a
	 * correction made, which the player hasn't seen. With nothing found the match is marked `gone`
	 * and stays until the player records or deletes it: it is never sent by itself. A read that finds
	 * nothing is believed once for each question. When "Record this match" then asks the same again,
	 * that read was behind, and the question stays. `checked` is a read the player asked for by
	 * pressing No, which is always believed. Resolves to true when the match changed.
	 */
	async stillThere(
		id: string,
		shown: readonly MatchCode[],
		there: readonly MatchCode[],
		checked = false
	): Promise<boolean> {
		if (there.length > 0) {
			return this.#answer(id, shown, false, (stored) => {
				const named = (stored.body.separate_from ?? []) as MatchCode[];
				const asks = askNow(shown, there, named);
				if (sameCodes(asks, shown)) return null;
				return { ...stored, problem: stored.problem && { ...stored.problem, earlier: asks } };
			});
		}
		const question = [id, ...shown].join(' ');
		if (!checked && this.#foundGone.includes(question)) return false;
		this.#foundGone.push(question);
		return this.#answer(id, shown, false, (stored) => ({
			...stored,
			problem: stored.problem && { ...stored.problem, gone: true }
		}));
	}

	/**
	 * "Record this match", on a match whose earlier matches are `gone`: send it, naming nothing new.
	 * Resolves to false, and rejects, as `playedAgain` does.
	 */
	async recordGone(id: string, shown: readonly MatchCode[]): Promise<boolean> {
		const changed = await this.#answer(id, shown, true, (stored) => ({ ...stored, problem: null }));
		if (changed) this.#sendSoon();
		return changed;
	}

	/** "Delete", on a match whose earlier matches are `gone`. Resolves and rejects as `sameMatch`. */
	deleteGone(id: string, shown: readonly MatchCode[]): Promise<boolean> {
		return this.#answer(id, shown, true, () => 'remove');
	}

	/**
	 * Change a match only while it still asks about exactly the matches that were shown, in the
	 * state they were shown in (`gone` or not). `change` gives null to leave it as it is.
	 */
	async #answer(
		id: string,
		shown: readonly MatchCode[],
		gone: boolean,
		change: (stored: QueuedMatch) => QueuedMatch | 'remove' | null
	): Promise<boolean> {
		const run = this.#run;
		const account = this.#account;
		let changed = false;
		await this.#deps.store.update(id, (stored) => {
			if (!stored || stored.account !== account || stored.problem?.kind !== 'again') return null;
			if (!sameCodes(stored.problem.earlier, shown)) return null;
			if ((stored.problem.gone === true) !== gone) return null;
			const next = change(stored);
			changed = next !== null;
			return next;
		});
		await this.#reload(run);
		return changed;
	}

	#sendSoon(): void {
		if (this.#flushing) this.#again = true;
		else void this.flush();
	}

	/**
	 * Delete every account's matches that were queued more than `MAX_QUEUE_AGE_DAYS` ago, so a
	 * player who never signs in on this device again leaves nothing behind. Each account keeps a
	 * count of what was deleted (a number only), which is told to that player at their next sign
	 * in. The count is written in the same step as the delete, so nothing goes unreported.
	 */
	purgeExpired(): Promise<void> {
		this.#purging ??= (async () => {
			try {
				const cutoff = this.#deps.now().getTime() - MAX_QUEUE_AGE_DAYS * 24 * 60 * 60 * 1000;
				const old = (await this.#deps.store.listAll()).filter(
					(item) => Date.parse(item.queuedAt) < cutoff
				);
				if (old.length === 0) return;
				await this.#deps.store.expire(old.map(({ id, account }) => ({ id, account })));
				const run = this.#run;
				await this.#reload(run);
				await this.#loadExpired(run);
			} catch {
				// The store failed. The cleanup runs again the next time the app opens.
			} finally {
				this.#purging = null;
			}
		})();
		return this.#purging;
	}

	/** The player has read the notice about deleted matches: forget the count. */
	async dismissExpired(): Promise<void> {
		const account = this.#account;
		this.expired = 0;
		if (!account) return;
		try {
			await this.#deps.store.clearExpired(account);
		} catch {
			// The notice may show once more on the next sign in.
		}
	}

	async #loadExpired(run: number): Promise<void> {
		const account = this.#account;
		if (!account) return;
		try {
			const count = await this.#deps.store.expiredCount(account);
			if (run === this.#run) this.expired = count;
		} catch {
			// No count could be read. It stays on the device for the next sign in.
		}
	}

	/** Delete one match from this device, because the player asked to. */
	async remove(id: string): Promise<void> {
		await this.#deps.store.remove(id);
		this.items = this.items.filter((item) => item.id !== id);
	}

	/**
	 * Delete this account's queue from the device and stop showing it. For a sign out on purpose
	 * or a deleted account. A session that ends by itself is not a sign out: keep the queue then.
	 */
	async forget(): Promise<void> {
		const account = this.#account;
		this.#run++;
		this.#stopRetrying();
		this.#account = null;
		this.#email = null;
		this.items = [];
		this.sent.clear();
		this.reason = 'idle';
		this.expired = 0;
		this.sending = false;
		if (account) await this.#deps.store.removeAccount(account);
	}

	/**
	 * Delete the queue of the account with this email from the device, even when the queue shows
	 * nobody now (a deletion whose session a 401 had already ended). It stops showing the queue
	 * only when it is that account's: another account's view is never cleared.
	 */
	async forgetEmail(email: string): Promise<void> {
		// The account shown now: clear its view at once, before any await.
		if (this.#account && this.#email === email) return this.forget();
		const account = await this.#deps.accountKey(email);
		if (account === this.#account) return this.forget();
		await this.#deps.store.removeAccount(account);
	}

	/** Call `listener` with the matches that left the queue after each send. Returns a stop. */
	onSent(listener: (sent: SentMatch[]) => void): () => void {
		this.#listeners.push(listener);
		return () => {
			this.#listeners = this.#listeners.filter((l) => l !== listener);
		};
	}

	/**
	 * Ask `check` right before each match is sent whether the account with this email is still the one
	 * this tab has signed in. `setAccount` can come a moment after the session changed, and the API
	 * client, which asks the backend before every change, compares its answer with the session and
	 * not with this queue. `check` must answer at once, so nothing can change in between. Returns a
	 * stop.
	 */
	setAccountCheck(check: (email: string) => boolean): () => void {
		this.#checkAccount = check;
		return () => {
			if (this.#checkAccount === check) this.#checkAccount = null;
		};
	}

	/**
	 * Send again when the connection comes back, when the app comes back to the screen and, after a
	 * send that got no answer, by itself with a growing delay while the page is on the screen. There
	 * is no Background Sync, because iOS doesn't have it. Returns a function that stops this.
	 */
	start(target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window): () => void {
		this.#started = true;
		const update = () => {
			this.#readOnline();
			if (!this.online) return;
			this.#tries = 0;
			if (this.waiting.length > 0) void this.flush();
		};
		const offline = () => {
			this.online = false;
		};
		const visible = () => {
			if (this.#deps.visible()) update();
		};
		target.addEventListener('online', update);
		target.addEventListener('offline', offline);
		target.addEventListener('visibilitychange', visible);
		return () => {
			this.#started = false;
			this.#stopRetrying();
			target.removeEventListener('online', update);
			target.removeEventListener('offline', offline);
			target.removeEventListener('visibilitychange', visible);
		};
	}

	async #reload(run: number): Promise<void> {
		const account = this.#account;
		if (!account) return;
		try {
			const items = await this.#deps.store.list(account);
			if (run === this.#run) this.items = items;
		} catch {
			// Nothing could be read. Keep what this tab knows.
		}
	}
}

export function createOfflineQueue(deps: Partial<QueueDeps> = {}): OfflineQueue {
	return new OfflineQueue({
		store: deps.store ?? indexedDbStore(),
		send: deps.send ?? sendQueued,
		accountKey: deps.accountKey ?? accountKey,
		online: deps.online ?? (() => typeof navigator === 'undefined' || navigator.onLine !== false),
		visible:
			deps.visible ??
			(() => typeof document === 'undefined' || document.visibilityState === 'visible'),
		newId: deps.newId ?? (() => crypto.randomUUID()),
		// eslint-disable-next-line svelte/prefer-svelte-reactivity -- a timestamp to store, not state
		now: deps.now ?? (() => new Date()),
		exclusive: deps.exclusive ?? webLock
	});
}

/** The app-wide queue. The root layout sets its account. */
export const offlineQueue = createOfflineQueue();
