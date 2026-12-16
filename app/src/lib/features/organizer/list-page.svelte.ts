import { onDestroy, tick, untrack } from 'svelte';
import { MFA_REQUIRED, toAppError, type AppError } from '#lib/api/index.js';
import { AccountChanged } from './services.js';

/** What the last change did, shown in the done notice. `count` makes each one a new message. */
export type Done = { count: number; title: string; text: string | null };

/**
 * What a page shows in place of the list: `list` reads it, `two-factor` asks for two-factor sign-in
 * and reads nothing, `manager` reads nothing and drops what it has, and null waits for the
 * membership.
 */
export type ListView = 'list' | 'two-factor' | 'manager' | null;

export type ListPageOptions<T> = {
	/** Reads the list. It throws `AccountChanged` when another account signed in meanwhile. */
	read: () => Promise<T[]>;
	/** What the page shows now, read by the effect that decides whether to read. */
	view: () => ListView;
};

/**
 * The read-and-guard state that the Members and Platforms pages share: one list the backend
 * answers for, with a counter so an older answer never overwrites a newer read or change, the
 * two-factor prompt, the done notice, and where focus goes back to when a confirm closes. Create
 * it while the component starts, because it ends its own reads and starts its effect there.
 *
 * Display only: the backend decides who may see or change the list.
 */
export class ListPage<T> {
	/** Null until the list is read. */
	rows = $state<T[] | null>(null);
	loadFailure = $state<Pick<AppError, 'kind' | 'code'> | null>(null);
	/** The account has no two-factor, so the page asks for it in place of everything else. */
	needsTwoFactor = $state(false);
	/** What the last change did. */
	done = $state<Done | null>(null);

	/** Bound by the page: its content, which keeps focus when a button goes. */
	content = $state<HTMLDivElement | null>(null);
	/** Bound by `DoneNotice`. */
	notice = $state<HTMLDivElement | null>(null);

	#read: () => Promise<T[]>;
	#view: () => ListView;
	#destroyed = false;
	/** Counts the reads, so an older one never overwrites a newer read or change. */
	#reads = 0;
	#reading = false;
	/** What opened the confirm. Not every browser focuses a pressed button, so it is kept here. */
	#opener: HTMLElement | null = null;
	/** Where focus goes when the confirm closes, if not back to its button. */
	#afterChange: (() => HTMLElement | null) | null = null;

	constructor({ read, view }: ListPageOptions<T>) {
		this.#read = read;
		this.#view = view;
		onDestroy(() => (this.#destroyed = true));
		$effect(() => {
			const next = this.#view();
			untrack(() => {
				if (next === null) return;
				if (next === 'two-factor') return this.askForTwoFactor();
				this.needsTwoFactor = false;
				if (next === 'manager') return this.dropRows();
				void this.load();
			});
		});
	}

	/** True once the page is gone: nothing it was waiting for may touch it. */
	get destroyed(): boolean {
		return this.#destroyed;
	}

	async load(): Promise<void> {
		const mine = ++this.#reads;
		const current = () => !this.#destroyed && mine === this.#reads;
		this.#reading = true;
		this.loadFailure = null;
		try {
			const found = await this.#read();
			if (current()) this.rows = found;
		} catch (cause) {
			if (!current() || cause instanceof AccountChanged) return;
			const error = toAppError(cause);
			if (error.code === MFA_REQUIRED) this.askForTwoFactor();
			else this.loadFailure = { kind: error.kind, code: error.code };
		} finally {
			if (mine === this.#reads) this.#reading = false;
		}
	}

	setRows(next: T[]): void {
		this.rows = next;
		// A read that is out started before this change, so its answer may be older.
		if (this.#reading) void this.load();
	}

	/** A whole list, just read, so an earlier failure to read it is over. */
	showFresh(next: T[]): void {
		this.loadFailure = null;
		this.setRows(next);
	}

	/** Drops the list, and the answer of any read that is out. */
	dropRows(): void {
		this.#reads++;
		this.#reading = false;
		this.rows = null;
		this.loadFailure = null;
	}

	askForTwoFactor(): void {
		this.dropRows();
		this.needsTwoFactor = true;
	}

	async loadAgain(): Promise<void> {
		void this.load();
		// The button is gone. The content stays, whatever it shows next, so focus stays with it.
		await tick();
		this.content?.focus();
	}

	/** Shows the done notice, as a new message. */
	announce(title: string, text: string | null = null): void {
		this.done = { count: (this.done?.count ?? 0) + 1, title, text };
	}

	/** Shows the done notice and moves focus to it. */
	async say(title: string, text: string | null = null): Promise<void> {
		this.announce(title, text);
		await tick();
		this.notice?.focus();
	}

	/** A refusal that needs two-factor: the prompt takes the page, and focus goes to it. */
	async refuseForTwoFactor(): Promise<void> {
		this.askForTwoFactor();
		await tick();
		this.content?.focus();
	}

	/** A confirm opens from `button`, and gives focus back to it. */
	opened(button: HTMLElement): void {
		this.#opener = button;
		this.#afterChange = null;
	}

	/** A change worked: focus goes to the done notice when the confirm closes. */
	focusNoticeAfter(): void {
		this.#afterChange = () => this.notice;
	}

	/** Focus goes to the content when the confirm closes, as its button may be gone. */
	focusContentAfter(): void {
		this.#afterChange = () => this.content;
	}

	/** The confirm said the account needs two-factor. */
	mfaRequired(): void {
		this.askForTwoFactor();
		this.focusContentAfter();
	}

	/** The confirm closed. */
	closed(): void {
		const back = this.#afterChange
			? this.#afterChange()
			: this.#opener?.isConnected
				? this.#opener
				: this.content;
		back?.focus();
	}
}
