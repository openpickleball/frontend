/** Helpers for the highest rating tests: made-up answers, and a loaded view. */
import type { OpenComponents } from '#lib/api/index.js';
import { OwnInsightView } from './own-insight-view.svelte.js';
import { PROFILE_CODE } from './partner-stats-testing.js';
import type { FormatPeaks, HighRating, PeakRatings } from './types.js';

type Schemas = OpenComponents['schemas'];

/** One high, reached on 4 Oct 2026. */
export const high = (more: Partial<HighRating> = {}): HighRating => ({
	rating: 3.46,
	reliability: 64,
	reachedOn: '2026-10-04',
	demonstration: true,
	...more
});

const LIFETIME = high({ rating: 3.58, reliability: 71, reachedOn: '2025-06-14' });

/** Doubles with two different highs, and no Singles. */
export const PEAKS: PeakRatings = {
	code: PROFILE_CODE,
	windowDays: 365,
	minimumReliability: 60,
	formats: { doubles: { windowPeak: high(), lifetimeHigh: LIFETIME } }
};

/** The same answer with other highs in Doubles. */
export const doublesPeaks = (
	doubles: Partial<FormatPeaks>,
	more: Partial<PeakRatings> = {}
): PeakRatings => ({
	...PEAKS,
	formats: { doubles: { windowPeak: high(), lifetimeHigh: LIFETIME, ...doubles } },
	...more
});

/** No highest rating in any format. */
export const NO_PEAKS: PeakRatings = { ...PEAKS, formats: {} };

/** One high as the API sends it. */
export const highOut = (
	more: Partial<Schemas['PeakRatingOut']> = {}
): Schemas['PeakRatingOut'] => ({
	rating: 3.4567,
	reliability: 64.4,
	reached_on: '2026-10-04',
	official: true,
	spec_version: '1.0.0',
	demonstration: true,
	...more
});

/** A view that has loaded `value`: an answer, `null` for a 404, an error, or `'loading'`. */
export async function loadedPeaks(
	value: PeakRatings | null | Error | 'loading'
): Promise<OwnInsightView<PeakRatings>> {
	const view = new OwnInsightView(async () => {
		if (value === 'loading') return new Promise<never>(() => {});
		if (value instanceof Error) throw value;
		return value;
	});
	const loading = view.load(PROFILE_CODE);
	if (value !== 'loading') await loading;
	return view;
}
