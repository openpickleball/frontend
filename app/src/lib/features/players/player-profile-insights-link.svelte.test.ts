import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import PlayerProfile from './player-profile.svelte';
import { STATS, formatStats } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';
import type { PlayerRatings, PlayerStats, Rating } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

// The "Insights" link in "Current ratings" shows only when its page has something to show: a
// rating in some format, or a played match. Made-up player.

const CODE = 'P-9HJD-3XKB';
const NO_RATINGS: PlayerRatings = { demonstration: true, ratings: [] };
const RATED: PlayerRatings = {
	demonstration: true,
	ratings: [
		{
			format: 'doubles',
			value: 3.21,
			reliability: 64,
			importedReliability: null,
			established: true,
			reliabilityLevel: 'reliable',
			demonstration: true,
			updatedAt: '2026-11-17T09:00:00Z',
			matchesPlayed: 12,
			lastPlayed: '2026-11-17'
		} satisfies Rating
	]
};
const NO_STATS: PlayerStats = { demonstration: true, formats: [] };

async function show(ratings: PlayerRatings, stats: PlayerStats) {
	const view = new PlayerStatsView(async () => stats);
	await render(PlayerProfile, {
		code: CODE,
		deps: {
			fetchProfile: async (code) => ({
				code,
				displayName: 'Oren Quill',
				city: null,
				region: null,
				genderDivision: null,
				age: null,
				picture: null
			}),
			engineVersion: noVersion,
			fetchRatings: async () => ratings
		},
		stats: view,
		ratingsHref: '/players/x/insights'
	});
	await expect.element(page.getByRole('heading', { level: 1, name: 'Oren Quill' })).toBeVisible();
}

const link = () => page.getByRole('link', { name: 'Insights' });

describe('PlayerProfile Insights link', () => {
	it('is left out with no rating and no played match', async () => {
		await show(NO_RATINGS, NO_STATS);
		await expect.element(link()).not.toBeInTheDocument();
	});

	it('shows with a rating', async () => {
		await show(RATED, NO_STATS);
		await expect.element(link()).toBeVisible();
	});

	it('shows with a played match and no rating', async () => {
		await show(NO_RATINGS, STATS);
		await expect.element(link()).toBeVisible();
	});

	it('is left out when every format has no played match', async () => {
		await show(NO_RATINGS, { demonstration: true, formats: [formatStats({ matchesPlayed: 0 })] });
		await expect.element(link()).not.toBeInTheDocument();
	});
});
