import { MONTHS } from '#lib/domain/index.js';
import type { ChartUnlockProps } from '#lib/ui/chart/index.js';
import {
	ratingsOf,
	tilesOf,
	unlockOf,
	type RecapRating,
	type RecapRatingSpan,
	type RecapTile
} from './recap.js';
import type { MonthRecap } from './types.js';

/**
 * The words of the month recap (frontend#915), on top of what every recap shares. A month is the
 * text its address holds, such as `2026-09`.
 */

export const MONTH_PAGE_NAME = 'Month recap';
export const MONTH_PARAM = 'month';

const keyOf = (year: number, month: number) =>
	`${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}`;

/** The year and the month, from 1 to 12, of a month such as `2026-09`. */
export function splitMonth(key: string): { year: number; month: number } {
	const [year, month] = key.split('-').map(Number);
	return { year, month };
}

/**
 * The months with a recap to pick, by the device's calendar: from this month back to January of last
 * year, newest first. The same two years the season recap offers.
 */
export function recapMonths(now: Date = new Date()): readonly string[] {
	const [year, month] = [now.getFullYear(), now.getMonth() + 1];
	return Array.from({ length: month + 12 }, (_, back) =>
		back < month ? keyOf(year, month - back) : keyOf(year - 1, 12 - (back - month))
	);
}

/** The month in the address, or this month for anything but one of `months`. */
export function parseRecapMonth(raw: string | null, months: readonly string[]): string {
	return months.find((month) => month === raw) ?? months[0];
}

/** The address's query for a month, with the format pick kept for the way back to Insights. */
export function monthQuery(month: string, format: string): string {
	return `?${MONTH_PARAM}=${month}${format.replace('?', '&')}`;
}

const nameAlone = (key: string) => MONTHS[splitMonth(key).month - 1].label;

/** "September 2026". */
export const monthName = (key: string) => `${nameAlone(key)} ${splitMonth(key).year}`;

/** "December 2026 so far" for the month under way, and the name alone for one that is over. */
const monthWords = (key: string, thisMonth: string) =>
	key === thisMonth ? `${monthName(key)} so far` : monthName(key);

export const monthTitle = (key: string, thisMonth: string) => `Your ${monthWords(key, thisMonth)}`;
export const monthRatingsTitle = (key: string) => `Your ratings in ${monthName(key)}`;

function monthSpan({ year, month }: MonthRecap, thisMonth: string): RecapRatingSpan {
	const key = keyOf(year, month);
	const words = monthWords(key, thisMonth);
	return {
		kicker: words,
		said: `in ${words}`,
		file: key,
		// "Latest in September 2026" doesn't fit half the picture, so the year goes beside the format.
		short: nameAlone(key),
		full: monthName(key),
		period: monthName(key)
	};
}

/** The figures of a ready recap. A part with nothing in it is left out. */
export const monthTiles = (recap: MonthRecap, thisMonth: string): RecapTile[] =>
	tilesOf(recap, monthSpan(recap, thisMonth));

/** The ratings around the month, one entry per format sent, Doubles first. */
export const monthRatings = (recap: MonthRecap, thisMonth: string): RecapRating[] =>
	ratingsOf(recap.ratings, monthSpan(recap, thisMonth));

/** What an empty or sparse recap says, with the numbers as sent. */
export function monthUnlock(
	recap: MonthRecap,
	thisMonth: string
): Pick<ChartUnlockProps, 'text' | 'unlock'> {
	const key = keyOf(recap.year, recap.month);
	return unlockOf(recap, monthName(key), key === thisMonth);
}
