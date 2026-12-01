import { FORMAT_ORDER } from './ratings.js';
import type { DivisionFormat, RatingFormat } from './types.js';

/** The picker's first row. */
export type FormatGroup = 'singles' | 'doubles';

/** The picker's second row: the doubles rating to show. */
export type DoublesFormat = 'doubles' | 'mixed_doubles' | DivisionFormat;

/** The address parameter that carries the pick between the Ratings tab and Rating history. */
export const FORMAT_PARAM = 'format';

/**
 * The one format a page shows, picked with the two-row picker (frontend#408). Row one is Singles
 * or Doubles. With Doubles and the breakdown on, row two is Overall (the Doubles rating), Mixed or
 * the player's own division. It opens on Doubles > Overall unless `format` names another one.
 * With the breakdown off (another player's profile) only Singles and Doubles can be picked. A
 * division that is not the player's own (`division`) is never shown: the pick falls back to
 * Overall. It works no figure out.
 */
export class FormatPick {
	group = $state<FormatGroup>('doubles');
	doubles = $state<DoublesFormat>('doubles');

	#breakdown: boolean;
	#division: () => DivisionFormat | null;

	constructor({
		format = null,
		breakdown = true,
		division = () => null
	}: {
		/** The format to open on, such as the address parameter. Anything unknown is ignored. */
		format?: string | null;
		/** Offer row two. Off on another player's profile, which shows no breakdown. */
		breakdown?: boolean;
		/** The player's own division, read when the pick is used. */
		division?: () => DivisionFormat | null;
	} = {}) {
		this.#breakdown = breakdown;
		this.#division = division;
		const known = parseFormat(format);
		if (known) this.pick(known);
	}

	/** Row two shows: Doubles is picked and the page shows the breakdown. */
	get breakdown(): boolean {
		return this.#breakdown;
	}

	/** The player's own division, the third choice in row two, or null for none. */
	get division(): DivisionFormat | null {
		return this.#division();
	}

	/** The format the page shows. */
	get format(): RatingFormat {
		if (this.group === 'singles') return 'singles';
		if (!this.#breakdown) return 'doubles';
		if (this.doubles === 'doubles_women' || this.doubles === 'doubles_men') {
			return this.doubles === this.division ? this.doubles : 'doubles';
		}
		return this.doubles;
	}

	/**
	 * The query that keeps this pick in the address: empty for Doubles > Overall, which a page
	 * opens on anyway.
	 */
	get query(): string {
		return this.format === 'doubles' ? '' : `?${FORMAT_PARAM}=${this.format}`;
	}

	/** Show `format`. A breakdown format with the breakdown off picks Doubles. */
	pick(format: RatingFormat): void {
		if (format === 'singles') {
			this.group = 'singles';
			return;
		}
		this.group = 'doubles';
		this.doubles = this.#breakdown ? format : 'doubles';
	}
}

/** A format the app knows, or null. */
export function parseFormat(value: string | null | undefined): RatingFormat | null {
	return FORMAT_ORDER.find((format) => format === value) ?? null;
}
