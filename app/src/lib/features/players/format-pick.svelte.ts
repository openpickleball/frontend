import { FORMAT_ORDER } from './ratings.js';
import type { RatingFormat } from './types.js';

/** The picker's choices. */
export type FormatGroup = 'singles' | 'doubles';

/** The address parameter that carries the pick between the Ratings tab and Rating history. */
export const FORMAT_PARAM = 'format';

/**
 * The one format a page shows, picked with the picker (frontend#408): Singles or Doubles. It
 * opens on Doubles unless `format` names Singles. Any other known format, such as mixed doubles,
 * opens on Doubles. It works no figure out.
 */
export class FormatPick {
	group = $state<FormatGroup>('doubles');

	constructor({
		format = null
	}: {
		/** The format to open on, such as the address parameter. Anything unknown is ignored. */
		format?: string | null;
	} = {}) {
		const known = parseFormat(format);
		if (known) this.pick(known);
	}

	/** The format the page shows. */
	get format(): RatingFormat {
		return this.group;
	}

	/** The query that keeps this pick in the address: empty for Doubles, which a page opens on anyway. */
	get query(): string {
		return this.format === 'doubles' ? '' : `?${FORMAT_PARAM}=${this.format}`;
	}

	/** Show `format`. Any format but Singles picks Doubles. */
	pick(format: RatingFormat): void {
		this.group = format === 'singles' ? 'singles' : 'doubles';
	}
}

/** A format the app knows, or null. */
export function parseFormat(value: string | null | undefined): RatingFormat | null {
	return FORMAT_ORDER.find((format) => format === value) ?? null;
}
