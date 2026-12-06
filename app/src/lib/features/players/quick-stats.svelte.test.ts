import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { FormatPick } from './format-pick.svelte.js';
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import { STATS, formatStats } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';

// The quick stats line and the Ratings and stats link on a profile. Made-up player and numbers.

const CODE = 'P-9HJD-3XKB';
const HREF = `/players/${CODE}/ratings`;

const deps: PlayerProfileDeps = {
	fetchProfile: async (code) => ({
		code,
		displayName: 'Oren Quill',
		city: null,
		region: null,
		genderDivision: null,
		ageGroup: null
	}),
	fetchRatings: async () => ({
		demonstration: true,
		ratings: [
			{
				format: 'doubles',
				value: 3.21,
				reliability: 64,
				importedReliability: null,
				established: true,
				provisional: false,
				demonstration: true,
				updatedAt: '2026-11-17T09:00:00Z',
				matchesPlayed: 12,
				lastPlayed: '2026-11-17'
			}
		]
	})
};

async function show(stats: PlayerStatsView, pick = new FormatPick({ breakdown: false })) {
	return render(PlayerProfile, { code: CODE, deps, stats, pick, ratingsHref: HREF });
}

const line = () => page.getByTestId('quick-stats');
const link = () => page.getByRole('link', { name: 'Ratings and stats' });

describe('PlayerProfile quick stats', () => {
	it('shows Played, Won and Lost as sent, and a link to Ratings and stats', async () => {
		await show(new PlayerStatsView(async () => STATS));
		await expect.element(line()).toBeVisible();
		expect(line().element().textContent?.replace(/\s+/g, ' ').trim()).toBe(
			'Played 5 · Won 3 · Lost 1'
		);
		await expect.element(link()).toHaveAttribute('href', HREF);
	});

	it('follows the picker, and the link keeps the pick', async () => {
		await show(new PlayerStatsView(async () => STATS));
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect
			.poll(() => line().element().textContent?.replace(/\s+/g, ' ').trim())
			.toBe('Played 2 · Won 1 · Lost 1');
		await expect.element(link()).toHaveAttribute('href', `${HREF}?format=singles`);
	});

	it('shows no win share and none of the full stats, partners or chart', async () => {
		const screen = await show(new PlayerStatsView(async () => STATS));
		await expect.element(line()).toBeVisible();
		expect(line().element().textContent).not.toContain('%');
		await expect.element(page.getByRole('region', { name: 'Stats' })).not.toBeInTheDocument();
		await expect.element(page.getByRole('region', { name: 'Partners' })).not.toBeInTheDocument();
		await expect.element(page.getByTestId('player-rating-history')).not.toBeInTheDocument();
		expect(screen.container.textContent).not.toContain('Average partner rating');
	});

	it('shows only the link for a format with no counted match', async () => {
		await show(
			new PlayerStatsView(async () => ({
				demonstration: true,
				formats: [formatStats({ format: 'singles' })]
			}))
		);
		await expect.element(link()).toBeVisible();
		await expect.element(line()).not.toBeInTheDocument();
	});

	it('shows neither on a 404, with no word about why', async () => {
		await show(new PlayerStatsView(async () => null));
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		await expect.element(link()).not.toBeInTheDocument();
		await expect.element(line()).not.toBeInTheDocument();
	});
});
