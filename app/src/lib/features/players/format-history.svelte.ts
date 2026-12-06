import type { AppErrorKind } from '#lib/api/index.js';
import { HISTORY_PAGE_SIZE } from './ratings.js';
import type { RatingHistorySeries, SeriesStatus } from './rating-history-series.svelte.js';
import type { RatingChange, RatingFormat } from './types.js';

/** What the rating history list reads: one page of changes and how it loaded. */
export type HistoryPage = {
	/** `hidden` is the backend's 404, `error` any other failure. */
	readonly status: SeriesStatus;
	readonly items: readonly RatingChange[];
	/** How many changes there are in all, on every page. */
	readonly count: number;
	/** Where the page starts. */
	readonly offset: number;
	readonly errorKind: AppErrorKind | null;
	/** Load again after a failure. */
	retry(): unknown;
};

/**
 * The Rating history page's list (frontend#408): one format's changes, newest first, 5 a page.
 * The backend cannot filter its history by format, so this reads the whole history the chart
 * reads (`RatingHistorySeries`, at most the latest 500) and keeps the picked format's changes, in
 * the order the backend sent them. A new format starts on its first page. It works no rating out.
 */
export class FormatHistory implements HistoryPage {
	#series: RatingHistorySeries;
	#format: () => RatingFormat;
	/** The page asked for, and the format it was asked for in. */
	#at = $state<{ format: RatingFormat | null; offset: number }>({ format: null, offset: 0 });
	#keep: (change: RatingChange) => boolean;
	#all = $derived.by(() =>
		this.#series.items.filter((change) => change.format === this.#format() && this.#keep(change))
	);
	#items = $derived.by(() => this.#all.slice(this.offset, this.offset + HISTORY_PAGE_SIZE));

	/** With `keep`, only the changes it accepts, such as the ones no match made. */
	constructor(
		series: RatingHistorySeries,
		format: () => RatingFormat,
		keep: (change: RatingChange) => boolean = () => true
	) {
		this.#series = series;
		this.#format = format;
		this.#keep = keep;
	}

	get status(): SeriesStatus {
		return this.#series.status;
	}

	get items(): readonly RatingChange[] {
		return this.#items;
	}

	get count(): number {
		return this.#all.length;
	}

	get offset(): number {
		return this.#at.format === this.#format() ? this.#at.offset : 0;
	}

	get errorKind(): AppErrorKind | null {
		return this.#series.errorKind;
	}

	/** True when the backend has more changes than were read. */
	get truncated(): boolean {
		return this.#series.truncated;
	}

	/** Show the page that starts at `offset`, in the format picked now. */
	show(offset: number): void {
		this.#at = { format: this.#format(), offset: Math.max(0, offset) };
	}

	retry(): Promise<boolean> {
		return this.#series.retry();
	}
}
