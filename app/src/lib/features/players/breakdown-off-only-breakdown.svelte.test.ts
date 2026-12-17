import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import FormatStats from './format-stats.svelte';
import RatingsCard from './ratings-card.svelte';
import { formatStats, loadedStats } from './stats-testing.js';
import type { PlayerRatings } from './types.js';

/** No engine version, so the ratings popover reads nothing outside the test. */
const noVersion = async () => null;

// Made up: a player whose only rating and stats are in mixed doubles, a breakdown format.
const ONLY_MIXED_RATING: PlayerRatings = {
	demonstration: true,
	ratings: [
		{
			format: 'mixed_doubles',
			value: 3.42,
			reliability: 65,
			importedReliability: null,
			established: true,
			reliabilityLevel: 'reliable',
			demonstration: true,
			updatedAt: '2026-11-17T09:00:00Z',
			matchesPlayed: 3,
			lastPlayed: '2026-11-17'
		}
	]
};
const ONLY_MIXED_STATS = {
	demonstration: true,
	formats: [formatStats({ format: 'mixed_doubles' })]
};

describe('with breakdown off and only breakdown formats', () => {
	it('RatingsCard shows one Doubles tile with no rating, and no Singles tile', async () => {
		await render(RatingsCard, {
			engineVersion: noVersion,
			ratings: ONLY_MIXED_RATING,
			name: 'Oren Quill'
		});
		await expect.element(page.getByText('No Singles rating yet')).not.toBeInTheDocument();
		await expect.element(page.getByText('No Doubles rating yet')).toBeVisible();
		await expect.element(page.getByText(/doesn't have a rating yet/)).not.toBeInTheDocument();
	});

	it('RatingsCard shows the same tiles to the player about their own ratings', async () => {
		await render(RatingsCard, { engineVersion: noVersion, ratings: ONLY_MIXED_RATING });
		await expect.element(page.getByText('No Singles rating yet')).not.toBeInTheDocument();
		await expect.element(page.getByText('No Doubles rating yet')).toBeVisible();
	});

	it('RatingsCard keeps the plain line when the answer has no rating at all', async () => {
		await render(RatingsCard, {
			engineVersion: noVersion,
			ratings: { demonstration: true, ratings: [] },
			name: 'Oren Quill'
		});
		await expect
			.element(page.getByText("Oren Quill doesn't have a rating yet.", { exact: false }))
			.toBeVisible();
	});

	it('FormatStats says no counted Singles or Doubles matches, not no counted matches', async () => {
		await render(FormatStats, { view: await loadedStats(ONLY_MIXED_STATS) });
		await expect
			.element(page.getByText('No counted Singles or Doubles matches yet.'))
			.toBeVisible();
		await expect.element(page.getByText('No counted matches yet.')).not.toBeInTheDocument();
	});

	it('FormatStats keeps "No counted matches yet." when no match has counted at all', async () => {
		const empty = { demonstration: true, formats: [] };
		await render(FormatStats, { view: await loadedStats(empty) });
		expect(page.getByText('No counted matches yet.').elements()).toHaveLength(1);
	});
});
