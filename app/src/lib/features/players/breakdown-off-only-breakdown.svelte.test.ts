import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import FormatStats from './format-stats.svelte';
import RatingsCard from './ratings-card.svelte';
import RecordStrip from './record-strip.svelte';
import { formatStats, loadedStats } from './stats-testing.js';
import type { PlayerRatings } from './types.js';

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
			provisional: false,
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
	it('RatingsCard says another player has no Singles or Doubles rating, not no rating', async () => {
		await render(RatingsCard, { ratings: ONLY_MIXED_RATING, breakdown: false, name: 'Oren Quill' });
		await expect
			.element(page.getByText("Oren Quill doesn't have a Singles or Doubles rating yet."))
			.toBeVisible();
		await expect.element(page.getByText(/doesn't have a rating yet/)).not.toBeInTheDocument();
	});

	it('RatingsCard says the same to the player about their own ratings', async () => {
		await render(RatingsCard, { ratings: ONLY_MIXED_RATING, breakdown: false });
		await expect
			.element(page.getByText("You don't have a Singles or Doubles rating yet."))
			.toBeVisible();
	});

	it('RatingsCard keeps the plain line when the answer has no rating at all', async () => {
		await render(RatingsCard, {
			ratings: { demonstration: true, ratings: [] },
			breakdown: false,
			name: 'Oren Quill'
		});
		await expect
			.element(page.getByText("Oren Quill doesn't have a rating yet.", { exact: false }))
			.toBeVisible();
	});

	it('RecordStrip says no counted Singles or Doubles matches, not no counted matches', async () => {
		await render(RecordStrip, { view: await loadedStats(ONLY_MIXED_STATS), breakdown: false });
		await expect
			.element(page.getByText('No counted Singles or Doubles matches yet.'))
			.toBeVisible();
		await expect.element(page.getByText('No counted matches yet.')).not.toBeInTheDocument();
	});

	it('FormatStats says no counted Singles or Doubles matches, not no counted matches', async () => {
		await render(FormatStats, { view: await loadedStats(ONLY_MIXED_STATS), breakdown: false });
		await expect
			.element(page.getByText('No counted Singles or Doubles matches yet.'))
			.toBeVisible();
		await expect.element(page.getByText('No counted matches yet.')).not.toBeInTheDocument();
	});

	it('both keep "No counted matches yet." when no match has counted at all', async () => {
		const empty = { demonstration: true, formats: [] };
		await render(RecordStrip, { view: await loadedStats(empty), breakdown: false });
		await render(FormatStats, { view: await loadedStats(empty), breakdown: false });
		expect(page.getByText('No counted matches yet.').elements()).toHaveLength(2);
	});
});
