import type { ChartUnlockProps } from '#lib/ui/chart/index.js';
import {
	ratingsOf,
	tilesOf,
	unlockOf,
	type RecapRating,
	type RecapRatingSpan,
	type RecapTile
} from './recap.js';
import type { SeasonRecap } from './types.js';

export { RECAP_NOTE } from './recap.js';

/** The words of the season recap (frontend#807): the year's, on top of what every recap shares. */

export const RECAP_PAGE_NAME = 'Season recap';
export const YEAR_PARAM = 'year';

/** The two years with a recap to pick, by the device's calendar: this year, then last year. */
export function recapYears(now: Date = new Date()): readonly [number, number] {
	return [now.getFullYear(), now.getFullYear() - 1];
}

/** The year in the address, or this year for anything but one of `years`. */
export function parseRecapYear(raw: string | null, years: readonly [number, number]): number {
	return years.find((year) => String(year) === raw) ?? years[0];
}

/** The address's query for a year, with the format pick kept for the way back to Insights. */
export function recapQuery(year: number, format: string): string {
	return `?${YEAR_PARAM}=${year}${format.replace('?', '&')}`;
}

/** "2026 so far" for the year under way, and the year alone for one that is over. */
const yearWords = (year: number, thisYear: number) =>
	year === thisYear ? `${year} so far` : String(year);

export const recapTitle = (year: number, thisYear: number) => `Your ${yearWords(year, thisYear)}`;
export const recapRatingsTitle = (year: number) => `Your ratings in ${year}`;

function yearSpan(year: number, thisYear: number): RecapRatingSpan {
	const words = yearWords(year, thisYear);
	const alone = String(year);
	return { kicker: words, said: `in ${words}`, file: alone, short: alone, full: alone };
}

/** The figures of a ready recap. A part with nothing in it is left out. */
export const recapTiles = (recap: SeasonRecap, thisYear: number): RecapTile[] =>
	tilesOf(recap, yearSpan(recap.year, thisYear));

/** The ratings around the year, one entry per format sent, Doubles first. */
export const recapRatings = ({ year, ratings }: SeasonRecap, thisYear: number): RecapRating[] =>
	ratingsOf(ratings, yearSpan(year, thisYear));

/** What an empty or sparse recap says, with the numbers as sent. */
export const recapUnlock = (
	recap: SeasonRecap,
	thisYear: number
): Pick<ChartUnlockProps, 'text' | 'unlock'> =>
	unlockOf(recap, String(recap.year), recap.year === thisYear);
