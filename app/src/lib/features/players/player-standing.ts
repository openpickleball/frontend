import type { ChartColumn, ChartRow } from '#lib/ui/chart/index.js';
import { FORMAT_LABELS } from './ratings.js';
import type { RatingFormat } from './types.js';

/**
 * The words for "Where you stand" on your own Insights page (frontend#366). Each is written from
 * the percentile the rating lookup sent (`percentile`, the share of the other ranked players in
 * the format rated lower), printed as sent: the app never works one out (hard rule 2). The copy
 * never calls it an OPEN ranking or an official standing (hard rule 3).
 */

export const STANDING_TITLE = 'Where you stand';
/** Over the bar, while your age group and division are in the section too (frontend#1001). */
export const RANKED_TITLE = 'Among ranked players';

const lower = (format: RatingFormat) => FORMAT_LABELS[format].toLowerCase();

/** "Your doubles rating is higher than 64% of ranked players." */
export function standingSummary(format: RatingFormat, percentile: number): string {
	return `Your ${lower(format)} rating is higher than ${percentile}% of ranked players.`;
}

/** The table's caption: "Your doubles rating against ranked players". */
export function standingCaption(format: RatingFormat): string {
	return `Your ${lower(format)} rating against ranked players`;
}

export const STANDING_COLUMNS: readonly ChartColumn[] = [
	{ key: 'format', label: 'Format' },
	{ key: 'higher', label: 'Higher than', align: 'end' }
];

/** One row: the format's name and the percentile as sent. */
export function standingRows(format: RatingFormat, percentile: number): ChartRow[] {
	return [{ key: format, cells: [FORMAT_LABELS[format], `${percentile}%`] }];
}

/**
 * The query for the rankings on the Players page, in the picked format, as that page writes it:
 * nothing for Doubles, its default, and `?format=singles` for Singles.
 */
export function rankingsQuery(format: RatingFormat): string {
	return format === 'doubles' ? '' : `?format=${format}`;
}
