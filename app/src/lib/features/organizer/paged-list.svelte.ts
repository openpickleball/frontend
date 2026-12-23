import { tick } from 'svelte';
import { isAppError, type AppErrorKind } from '#lib/api/index.js';
import { AccountChanged } from './services.js';

/**
 * A list that a section of the Event page reads one page at a time, with Newer and Older
 * (`page-nav.svelte`). The page is in-page state. Only the last read counts, and an answer for an
 * account that is gone is dropped: the page is on its way out, so the list says nothing.
 */
export class PagedList<T> {
	status = $state<'loading' | 'ready' | 'error'>('loading');
	items = $state.raw<T[]>([]);
	count = $state(0);
	offset = $state(0);
	errorKind = $state<AppErrorKind | null>(null);
	readonly pageSize: number;
	/** Says what the page shows, and takes focus after a turn. `page-nav.svelte` sets it. */
	range = $state<HTMLElement | null>(null);

	#read: (offset: number) => Promise<{ items: T[]; count: number }>;
	#reads = 0;

	constructor(read: (offset: number) => Promise<{ items: T[]; count: number }>, pageSize: number) {
		this.#read = read;
		this.pageSize = pageSize;
	}

	/** Resolves `false` when the answer was dropped. */
	async load(from: number): Promise<boolean> {
		const mine = ++this.#reads;
		this.status = 'loading';
		this.offset = from;
		try {
			const page = await this.#read(from);
			if (mine !== this.#reads) return false;
			this.items = page.items;
			this.count = page.count;
			this.status = 'ready';
		} catch (error) {
			if (mine !== this.#reads || error instanceof AccountChanged) return false;
			this.errorKind = isAppError(error) ? error.kind : null;
			this.status = 'error';
		}
		return true;
	}

	retry = (): Promise<boolean> => this.load(this.offset);
	newer = (): Promise<void> => this.turn(Math.max(0, this.offset - this.pageSize));
	older = (): Promise<void> => this.turn(this.offset + this.pageSize);

	/** Newer and Older go away while the page loads, so focus moves to what it shows. */
	async turn(from: number): Promise<void> {
		await this.load(from);
		await tick();
		this.range?.focus();
	}

	/** For the section going away: any read on its way is dropped. */
	stop(): void {
		this.#reads++;
	}
}
