/**
 * Finds the names behind the codes in the record form's slots (frontend#570).
 *
 * Each answer goes to the slots that hold its code when it arrives and have no name, so a late one
 * never lands on another player. A code is asked for once at a time, and never again once it has an
 * answer. A failed lookup is not an answer: it leaves the code alone until `fill` is called.
 */
import type { PlayerCode } from '#lib/domain/index.js';
import type { SearchResult } from '#lib/features/find-players/index.js';
import type { Slot } from './form.svelte.js';

/** Finds the player with a whole OPEN code, as `lookupPlayer` does. */
export type LookupFn = (code: PlayerCode) => Promise<SearchResult>;

export class CodeNames {
	readonly #lookup: LookupFn;
	readonly #slots: () => Slot[];
	/** The name found for each code, or null when no active player has it. */
	readonly #answers = new Map<PlayerCode, string | null>();
	/** Each code being looked up, and whether to ask once more if that fails. */
	readonly #asking = new Map<PlayerCode, { again: boolean }>();
	#stopped = false;

	constructor(lookup: LookupFn, slots: () => Slot[]) {
		this.#lookup = lookup;
		this.#slots = slots;
	}

	/** Name every slot that has a code and no answer yet: as the form opens, and back online. */
	fill(): void {
		for (const { code, name, notFound } of this.#slots()) {
			if (!code || name || notFound) continue;
			const open = this.#asking.get(code);
			// It may have been sent before the connection came back, and fail.
			if (open) open.again = true;
			else this.ask(code);
		}
	}

	/** Name the slots with this code, from the answer it has or a new lookup. */
	ask(code: PlayerCode): void {
		if (this.#answers.has(code)) this.#show(code);
		else if (!this.#stopped && !this.#asking.has(code)) void this.#find(code);
	}

	/** Ask nothing more, and drop what is still to come. */
	stop(): void {
		this.#stopped = true;
	}

	async #find(code: PlayerCode): Promise<void> {
		const asked = { again: false };
		this.#asking.set(code, asked);
		const result = await this.#lookup(code);
		this.#asking.delete(code);
		if (this.#stopped) return;
		if (result.ok) {
			this.#answers.set(code, result.items[0]?.name ?? null);
			this.#show(code);
		} else if (asked.again && this.#slots().some((slot) => slot.code === code && !slot.name)) {
			this.ask(code);
		}
	}

	#show(code: PlayerCode): void {
		const name = this.#answers.get(code);
		for (const slot of this.#slots()) {
			if (slot.code !== code || slot.name) continue;
			if (name) slot.name = name;
			else slot.notFound = true;
		}
	}
}
