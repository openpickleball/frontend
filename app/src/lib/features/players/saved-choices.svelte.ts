import { failureAdvice, isAppError } from '#lib/api/index.js';

/** For a fault in the app itself. A lost connection is an `AppError` with its own message. */
const FALLBACK = `We couldn't save that. ${failureAdvice(null)}`;

/** Why a save failed, to show: the backend's message for `field` when it sent one. */
export function messageOf(error: unknown, field?: string): string {
	if (!isAppError(error)) return FALLBACK;
	const own = field ? error.fields[field]?.[0] : undefined;
	return own ?? error.message;
}

/**
 * Choices that each save on their own: a change shows at once, and goes back to what the backend
 * last said when its save fails.
 *
 * The backend may handle overlapping saves in either order, so an answer is the authority only
 * for the choice it saved, and an answer older than one already applied for the same choice is
 * stale. `SettingsStore` (Profile visibility) and `EmailSettingsStore` use it.
 */
export class SavedChoices<T extends Record<string, unknown>> {
	/** What shows. Null until the first `reset`. */
	value = $state<T | null>(null);
	/** Why the last change was not saved, or null. */
	error = $state<string | null>(null);

	#run = 0;
	/** What the backend last said the choices are. */
	#confirmed: T | null = null;
	/** The newest change in flight for each choice. */
	#latest: Partial<Record<keyof T, number>> = {};
	#calls = 0;
	/**
	 * For each choice, the newest call whose answer was applied. An older answer for the same
	 * choice arriving later is stale.
	 */
	#applied: Partial<Record<keyof T, number>> = {};

	/** A load started: an answer still out changes nothing. */
	drop(): void {
		this.#run += 1;
		this.error = null;
	}

	/** Take a fresh read. */
	reset(values: T): void {
		this.#confirmed = { ...values };
		this.#latest = {};
		this.#applied = {};
		this.value = { ...values };
	}

	/**
	 * Show `value` for `key` at once and save it. Only what `read` gives for that choice is taken
	 * from the answer. Resolves to the answer once it is applied, and to null when it is stale or
	 * the save failed (`explain` words the failure), or before the first `reset`.
	 */
	async change<K extends keyof T, A>(
		key: K,
		value: T[K],
		save: () => Promise<A>,
		read: (answer: A) => T[K],
		explain: (error: unknown) => string
	): Promise<A | null> {
		const shown = this.value;
		if (!shown || !this.#confirmed) return null;
		const run = this.#run;
		const call = ++this.#calls;
		this.#latest[key] = call;
		this.error = null;
		this.value = { ...shown, [key]: value };
		try {
			const answer = await save();
			if (run !== this.#run || call < (this.#applied[key] ?? 0)) return null;
			this.#applied[key] = call;
			this.#confirmed = { ...this.#confirmed, [key]: read(answer) };
			return answer;
		} catch (error) {
			if (run === this.#run && this.#latest[key] === call) this.error = explain(error);
			return null;
		} finally {
			if (this.#latest[key] === call) delete this.#latest[key];
			if (run === this.#run) this.#settle();
		}
	}

	/** Show what the backend holds, except for choices still being saved. */
	#settle(): void {
		const shown = this.value;
		if (!this.#confirmed || !shown) return;
		const next = { ...this.#confirmed };
		for (const key of Object.keys(this.#latest) as (keyof T)[]) next[key] = shown[key];
		this.value = next;
	}
}
