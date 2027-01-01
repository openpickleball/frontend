import { MAX_SEPARATE_FROM, parseMatchCode, type MatchCode } from '#lib/domain/index.js';
import type { MatchBody, Problem, QueuedMatch } from './types.js';

/** What `update` does with a stored match. */
export type StoredChange = QueuedMatch | 'remove' | null;

/** Where queued matches are kept. Every method rejects when the storage can't be used. */
export type QueueStore = {
	/** This account's matches, oldest first. */
	list(account: string): Promise<QueuedMatch[]>;
	/** Add a match, or replace it by id. */
	put(item: QueuedMatch): Promise<void>;
	remove(id: string): Promise<void>;
	/**
	 * Change one match from what is stored now, in one step, so another tab can't change it in
	 * between. `change` gets the stored match, or null when there is none, and gives the match to
	 * store, `remove` to delete it, or null to leave it as it is.
	 */
	update(id: string, change: (stored: QueuedMatch | null) => StoredChange): Promise<void>;
	/** Delete every match of one account. */
	removeAccount(account: string): Promise<void>;
	/** Every account's matches, for the age cleanup. */
	listAll(): Promise<QueuedMatch[]>;
	/**
	 * Delete these matches and, in the same step, add to each account's count of deleted matches.
	 * The count is a number only: no match data and no email.
	 */
	expire(items: { id: string; account: string }[]): Promise<void>;
	/** How many of this account's matches were deleted for age and not yet reported. */
	expiredCount(account: string): Promise<number>;
	/** Forget that count, once the player has been told. */
	clearExpired(account: string): Promise<void>;
};

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

/** The match codes in a stored list, at most as many as can be named. */
function codesOf(value: unknown): MatchCode[] {
	if (!Array.isArray(value)) return [];
	const codes = value.flatMap((text) => codeOf(text) ?? []);
	return codes.slice(0, MAX_SEPARATE_FROM);
}
function codeOf(value: unknown): MatchCode | null {
	const parsed = typeof value === 'string' ? parseMatchCode(value) : null;
	return parsed?.ok ? parsed.value : null;
}

function problemOf(value: unknown): Problem | null | undefined {
	if (value === null) return null;
	if (!isObject(value)) return undefined;
	const { kind, message, fields, tooOld } = value;
	if (kind !== 'invalid' && kind !== 'duplicate' && kind !== 'refused' && kind !== 'again')
		return undefined;
	if (typeof message !== 'string' || !isObject(fields)) return undefined;
	const clean: Record<string, string[]> = {};
	for (const [key, messages] of Object.entries(fields)) {
		if (Array.isArray(messages)) clean[key] = messages.filter((m) => typeof m === 'string');
	}
	const problem: Problem = { kind, message, fields: clean, ...(tooOld === true ? { tooOld } : {}) };
	if (kind === 'again') {
		const earlier = codesOf(value.earlier);
		// A question about no match can't be asked. The match waits, and the next send looks again.
		if (earlier.length === 0) return null;
		return value.gone === true ? { ...problem, earlier, gone: true } : { ...problem, earlier };
	}
	const code = kind === 'duplicate' ? codeOf(value.code) : null;
	return code ? { ...problem, code } : problem;
}

/**
 * A stored record as a queued match, or null when it is not one. Stored data is not trusted. The
 * body is sent as it is, and the backend checks it. Only its named matches are checked here.
 */
export function parseQueued(raw: unknown): QueuedMatch | null {
	if (!isObject(raw)) return null;
	const { id, account, own, body, form, queuedAt } = raw;
	if (typeof id !== 'string' || typeof account !== 'string' || typeof own !== 'string') return null;
	if (typeof queuedAt !== 'string' || !isObject(body)) return null;
	const problem = problemOf(raw.problem);
	if (problem === undefined) return null;
	const checked = (
		'separate_from' in body ? { ...body, separate_from: codesOf(body.separate_from) } : body
	) as MatchBody;
	return { id, account, own, body: checked, form, queuedAt, problem };
}

const byAge = (a: QueuedMatch, b: QueuedMatch) => a.queuedAt.localeCompare(b.queuedAt);

/** A plain copy, so a Svelte state proxy never reaches the store. */
const plain = (item: QueuedMatch): QueuedMatch => JSON.parse(JSON.stringify(item));

/** A store in memory. For tests. */
export function memoryStore(): QueueStore & {
	all(): QueuedMatch[];
	counts(): Record<string, number>;
} {
	const items = new Map<string, QueuedMatch>();
	const expired = new Map<string, number>();
	return {
		async listAll() {
			return [...items.values()].map(plain).sort(byAge);
		},
		async expire(list) {
			for (const { id, account } of list) {
				if (items.delete(id)) expired.set(account, (expired.get(account) ?? 0) + 1);
			}
		},
		async expiredCount(account) {
			return expired.get(account) ?? 0;
		},
		async clearExpired(account) {
			expired.delete(account);
		},
		counts: () => Object.fromEntries(expired),
		async list(account) {
			return [...items.values()]
				.filter((i) => i.account === account)
				.map(plain)
				.sort(byAge);
		},
		async put(item) {
			items.set(item.id, plain(item));
		},
		async remove(id) {
			items.delete(id);
		},
		async update(id, change) {
			const stored = items.get(id);
			const next = change(stored ? plain(stored) : null);
			if (next === 'remove') items.delete(id);
			else if (next) items.set(id, plain(next));
		},
		async removeAccount(account) {
			for (const [id, item] of items) if (item.account === account) items.delete(id);
			expired.delete(account);
		},
		all: () => [...items.values()].map(plain)
	};
}

export const DB_NAME = 'open-offline';
const DB_VERSION = 2;
const STORE = 'matches';
const BY_ACCOUNT = 'account';
/** One record per account: `{ account, count }`. A number, never match data. */
const EXPIRED = 'expired';

function request<T>(req: IDBRequest<T>): Promise<T> {
	return new Promise((resolve, reject) => {
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
}

function finished(tx: IDBTransaction): Promise<void> {
	return new Promise((resolve, reject) => {
		tx.oncomplete = () => resolve();
		tx.onerror = () => reject(tx.error);
		tx.onabort = () => reject(tx.error ?? new Error('The transaction was aborted.'));
	});
}

/**
 * The store in IndexedDB: database `open-offline`, object store `matches`, keyed by `id`, with an
 * index on `account`. The connection opens on first use. A failed open is tried again next time.
 * A browser can close the connection while the page stays open (frontend#1061). It is then opened
 * again, and starting a transaction is tried once more.
 */
export function indexedDbStore(
	factory: () => IDBFactory | undefined = () =>
		typeof indexedDB === 'undefined' ? undefined : indexedDB
): QueueStore {
	let opening: Promise<IDBDatabase> | null = null;

	function open(): Promise<IDBDatabase> {
		if (opening) return opening;
		/** Open again on the next use, unless that has happened already. */
		const forget = () => {
			if (opening === connection) opening = null;
		};
		const connection = new Promise<IDBDatabase>((resolve, reject) => {
			const idb = factory();
			if (!idb) {
				reject(new Error('IndexedDB is not available.'));
				return;
			}
			const req = idb.open(DB_NAME, DB_VERSION);
			req.onupgradeneeded = () => {
				const db = req.result;
				if (!db.objectStoreNames.contains(STORE)) {
					const store = db.createObjectStore(STORE, { keyPath: 'id' });
					store.createIndex(BY_ACCOUNT, 'account');
				}
				if (!db.objectStoreNames.contains(EXPIRED)) {
					db.createObjectStore(EXPIRED, { keyPath: 'account' });
				}
			};
			req.onsuccess = () => {
				const db = req.result;
				// Another tab with a newer version asks to upgrade: let it.
				db.onversionchange = () => {
					db.close();
					forget();
				};
				// The browser closed it by itself.
				db.onclose = forget;
				resolve(db);
			};
			req.onerror = () => reject(req.error);
			req.onblocked = () => reject(new Error('IndexedDB is blocked by another tab.'));
		}).catch((error: unknown) => {
			forget();
			throw error;
		});
		opening = connection;
		return connection;
	}

	/**
	 * Start a transaction and do `work` in it. A closed connection throws when a transaction starts,
	 * and the browser doesn't always send the `close` event first. Only that start is tried again, once:
	 * nothing is written by then. Once `work` runs, a failure goes to the caller, so a write that
	 * began is never repeated.
	 */
	async function transact<T>(
		names: string | string[],
		mode: IDBTransactionMode,
		work: (tx: IDBTransaction) => Promise<T>
	): Promise<T> {
		const connection = open();
		const db = await connection;
		let tx: IDBTransaction;
		try {
			tx = db.transaction(names, mode);
		} catch (error) {
			if (!(error instanceof DOMException) || error.name !== 'InvalidStateError') throw error;
			if (opening === connection) opening = null;
			tx = (await open()).transaction(names, mode);
		}
		return work(tx);
	}

	function write(names: string | string[], work: (tx: IDBTransaction) => void): Promise<void> {
		return transact(names, 'readwrite', (tx) => {
			const done = finished(tx);
			work(tx);
			return done;
		});
	}

	return {
		async listAll() {
			const rows = await transact(STORE, 'readonly', (tx) =>
				request(tx.objectStore(STORE).getAll())
			);
			return rows.flatMap((row) => parseQueued(row) ?? []).sort(byAge);
		},
		async expire(list) {
			if (list.length === 0) return;
			await write([STORE, EXPIRED], (tx) => {
				const matches = tx.objectStore(STORE);
				const counts = tx.objectStore(EXPIRED);
				const added = new Map<string, number>();
				for (const { id, account } of list) {
					matches.delete(id);
					added.set(account, (added.get(account) ?? 0) + 1);
				}
				for (const [account, n] of added) {
					const read = counts.get(account);
					read.onsuccess = () => {
						const before = isObject(read.result) ? Number(read.result.count) : 0;
						counts.put({ account, count: (Number.isFinite(before) ? before : 0) + n });
					};
				}
			});
		},
		async expiredCount(account) {
			const row = await transact(EXPIRED, 'readonly', (tx) =>
				request(tx.objectStore(EXPIRED).get(account))
			);
			const count = isObject(row) ? Number(row.count) : 0;
			return Number.isFinite(count) && count > 0 ? count : 0;
		},
		clearExpired: (account) => write(EXPIRED, (tx) => tx.objectStore(EXPIRED).delete(account)),
		async list(account) {
			const rows = await transact(STORE, 'readonly', (tx) =>
				request(tx.objectStore(STORE).index(BY_ACCOUNT).getAll(account))
			);
			return rows.flatMap((row) => parseQueued(row) ?? []).sort(byAge);
		},
		put: (item) => write(STORE, (tx) => tx.objectStore(STORE).put(plain(item))),
		remove: (id) => write(STORE, (tx) => tx.objectStore(STORE).delete(id)),
		update: (id, change) =>
			write(STORE, (tx) => {
				const store = tx.objectStore(STORE);
				// The write is made in the callback, so it belongs to the read's transaction.
				const read = store.get(id);
				read.onsuccess = () => {
					const next = change(parseQueued(read.result));
					if (next === 'remove') store.delete(id);
					else if (next) store.put(plain(next));
				};
			}),
		removeAccount: (account) =>
			write([STORE, EXPIRED], (tx) => {
				// Delete in the callback, while the transaction is still active.
				const keys = tx.objectStore(STORE).index(BY_ACCOUNT).getAllKeys(account);
				keys.onsuccess = () => {
					for (const key of keys.result) tx.objectStore(STORE).delete(key);
				};
				tx.objectStore(EXPIRED).delete(account);
			})
	};
}
