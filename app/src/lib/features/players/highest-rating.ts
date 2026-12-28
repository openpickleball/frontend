import type { OpenComponents } from '#lib/api/index.js';
import type { FormatGroup } from './format-pick.svelte.js';
import { FORMAT_LABELS, formatPlayedOn } from './ratings.js';
import type { FormatPeaks, HighRating, PeakRatings } from './types.js';

type Schemas = OpenComponents['schemas'];

/**
 * "Highest rating" on Insights (frontend#365): the words, and what shows for the picked format.
 * Every value is as the backend sent it. Nothing is worked out from the history, the current rating
 * or the other high.
 */

export const HIGHEST_TITLE = 'Highest rating';

const WAIT = 'A new match can take up to about a week to count here.';

/** Under the highs. */
export const HIGHEST_NOTE = `${WAIT} Reliability, from 0 to 100, is how settled the rating was right after that match.`;

/** One line of the section: a high, or why the window has none. */
export type HighestRow =
	{ label: string; high: HighRating } | { label: string; high: null; text: string };

function toHigh(dto: Schemas['PeakRatingOut']): HighRating {
	return {
		rating: dto.rating,
		reliability: dto.reliability,
		reachedOn: dto.reached_on,
		demonstration: dto.demonstration
	};
}

function toFormatPeaks(dto: Schemas['FormatPeaksOut']): FormatPeaks {
	return {
		windowPeak: dto.window_peak && toHigh(dto.window_peak),
		lifetimeHigh: toHigh(dto.lifetime_high)
	};
}

/** The highs in Singles and Doubles. Any other format in the answer is left out. */
export function toPeakRatings(dto: Schemas['PlayerPeakRatingsOut']): PeakRatings {
	const { singles, doubles } = dto.peaks;
	return {
		code: dto.code,
		windowDays: dto.window_days,
		minimumReliability: dto.minimum_reliability,
		formats: {
			...(singles && { singles: toFormatPeaks(singles) }),
			...(doubles && { doubles: toFormatPeaks(doubles) })
		}
	};
}

/** "last 12 months" for 365 days, or "last 180 days". */
const windowName = (days: number) => (days === 365 ? 'last 12 months' : `last ${days} days`);

/** The whole entry as sent, so one line never hides a second match. */
const sameHigh = (a: HighRating, b: HighRating) =>
	a.rating === b.rating && a.reliability === b.reliability && a.reachedOn === b.reachedOn;

/** The lines for `format`, or none when the player has no high in it. */
export function highestRows(peaks: PeakRatings, format: FormatGroup): HighestRow[] {
	const found = peaks.formats[format];
	if (!found) return [];
	const { windowPeak, lifetimeHigh } = found;
	const window = windowName(peaks.windowDays);
	if (windowPeak && sameHigh(windowPeak, lifetimeHigh)) {
		return [{ label: `Lifetime high, reached in the ${window}`, high: lifetimeHigh }];
	}
	const label = `Highest in the ${window}`;
	return [
		windowPeak
			? { label, high: windowPeak }
			: { label, high: null, text: `No match from the ${window} counts here yet.` },
		{ label: 'Lifetime high', high: lifetimeHigh }
	];
}

/** What shows without a high in `format`, with the minimum as sent. */
export function noHighestRating(peaks: PeakRatings, format: FormatGroup): string {
	return `No highest ${FORMAT_LABELS[format]} rating yet. It needs a match that leaves the reliability at ${peaks.minimumReliability} or more. ${WAIT}`;
}

/** "Reliability 64 out of 100". Only here does the app show the number (backend ADR 0079). */
export function reliabilityText(high: HighRating): string {
	return `Reliability ${Math.round(high.reliability)} out of 100`;
}

/** "After a match on 4 Oct 2026", or null when the backend sent no date. */
export function reachedText(high: HighRating): string | null {
	return high.reachedOn === null ? null : `After a match on ${formatPlayedOn(high.reachedOn)}`;
}
