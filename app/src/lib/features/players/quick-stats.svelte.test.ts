import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import PlayerProfile from './player-profile.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import { STATS, formatStats } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';

// The record at the foot of each tile and the Insights link on a profile. Made-up player and
// numbers.

const CODE = 'P-9HJD-3XKB';
const HREF = `/players/${CODE}/insights`;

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

async function show(stats: PlayerStatsView) {
	return render(PlayerProfile, { code: CODE, deps, stats, ratingsHref: HREF });
}

const lines = () => page.getByTestId('record-line').elements();
const text = (element: Element) => element.textContent?.replace(/\s+/g, ' ').trim();
const link = () => page.getByRole('link', { name: 'Insights' });
const tiles = () => page.getByTestId('ratings-main').getByRole('listitem').elements();

describe('PlayerProfile record and Insights link', () => {
	it('has no format picker, only a Singles tile and a Doubles tile', async () => {
		await show(new PlayerStatsView(async () => STATS));
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		await expect.element(page.getByTestId('format-picker')).not.toBeInTheDocument();
		await expect.element(page.getByRole('radio')).not.toBeInTheDocument();
		expect(tiles().map((tile) => text(tile)?.split(' ')[0])).toEqual(['Singles', 'Doubles']);
	});

	it("ends each tile with that format's Played, Won and Lost as sent, even with no rating", async () => {
		await show(new PlayerStatsView(async () => STATS));
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		const [singles, doubles] = tiles();
		// The deps have no Singles rating, and the tile still carries the Singles record.
		expect(text(singles)).toContain('No Singles rating yet');
		expect(text(singles)?.endsWith('Played 2 Won 1 Lost 1')).toBe(true);
		expect(text(doubles)?.endsWith('Played 5 Won 3 Lost 1')).toBe(true);
		expect(lines()).toHaveLength(2);
	});

	it('links to Insights at the page address, with no pick in it', async () => {
		await show(new PlayerStatsView(async () => STATS));
		await expect.element(link()).toHaveAttribute('href', HREF);
		await expect
			.element(page.getByRole('link', { name: 'Ratings and stats' }))
			.not.toBeInTheDocument();
	});

	it('shows no win share and none of the full stats, partners or chart', async () => {
		const screen = await show(new PlayerStatsView(async () => STATS));
		await expect.element(page.getByTestId('record-line').first()).toBeVisible();
		for (const line of lines()) expect(line.textContent).not.toContain('%');
		await expect.element(page.getByRole('region', { name: 'Stats' })).not.toBeInTheDocument();
		await expect.element(page.getByRole('region', { name: 'Partners' })).not.toBeInTheDocument();
		await expect.element(page.getByTestId('player-rating-history')).not.toBeInTheDocument();
		expect(screen.container.textContent).not.toContain('Average partner rating');
	});

	it('shows no record for a format with no counted match, only the link', async () => {
		await show(
			new PlayerStatsView(async () => ({
				demonstration: true,
				formats: [formatStats({ format: 'mixed_doubles' })]
			}))
		);
		await expect.element(link()).toBeVisible();
		await expect.element(page.getByTestId('record-line')).not.toBeInTheDocument();
	});

	it("keeps the tile's own matches line when the stats have no entry for its format", async () => {
		await show(
			new PlayerStatsView(async () => ({
				demonstration: true,
				formats: [formatStats({ format: 'mixed_doubles' })]
			}))
		);
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		expect(text(tiles()[1])).toContain('12 matches');
	});

	it('keeps each Played, Won and Lost pair whole at 375px', async () => {
		await page.viewport(375, 800);
		await show(new PlayerStatsView(async () => STATS));
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		for (const line of lines()) {
			for (const pair of line.children) {
				const rects = [...pair.getClientRects()];
				expect(new Set(rects.map((rect) => Math.round(rect.top))).size).toBe(1);
			}
		}
		expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(
			document.documentElement.clientWidth
		);
	});

	it('shows no record and no link on a 404, with no word about why', async () => {
		await show(new PlayerStatsView(async () => null));
		await expect.element(page.getByTestId('ratings')).toBeVisible();
		await expect.element(link()).not.toBeInTheDocument();
		await expect.element(page.getByTestId('record-line')).not.toBeInTheDocument();
	});
});
