import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import { FormatPick } from './format-pick.svelte.js';
import ProfileFixture from './player-profile-picker-fixture.test.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import { STATS, formatStats } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';
import type { PlayerRatings, PlayerStats, Rating, RatingChange, RatingFormat } from './types.js';

// Another player's profile with the format picker, row one only (frontend#408). Made-up player
// and numbers.

const CODE = 'P-9HJD-3XKB';
const OREN = buildCode('player', '9HJD3XK');

function rating(format: Rating['format'], value: number): Rating {
	return {
		format,
		value,
		reliability: 64,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: true,
		updatedAt: '2026-11-17T09:00:00Z',
		matchesPlayed: 12,
		lastPlayed: '2026-11-17'
	};
}

const RATINGS: PlayerRatings = {
	demonstration: true,
	ratings: [rating('singles', 3.05), rating('doubles', 3.79), rating('mixed_doubles', 3.42)]
};

const WITH_MIXED: PlayerStats = {
	demonstration: true,
	formats: [...STATS.formats, formatStats({ format: 'mixed_doubles', matchesPlayed: 9 })]
};

let made = 0;

/** Two made-up changes in `format`, the newer on day `day` of November 2026, with no match. */
function changes(format: RatingFormat, day: number): RatingChange[] {
	made++;
	return [0, 1].map((i) => ({
		format,
		kind: 'live_update',
		value: 3 + i / 10 + made / 100,
		reliability: 50,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: true,
		recordedAt: new Date(Date.UTC(2026, 10, day - i, 9)).toISOString(),
		match: null,
		delta: 0.1
	}));
}

const deps: PlayerProfileDeps = {
	fetchProfile: async (code) => ({
		code,
		displayName: 'Oren Quill',
		city: null,
		region: null,
		genderDivision: 'mens',
		ageGroup: null
	}),
	fetchRatings: async () => RATINGS
};

async function shown(history = [...changes('singles', 14), ...changes('doubles', 12)]) {
	const series = new RatingHistorySeries(async () => ({ items: history, count: history.length }));
	await series.load(OREN);
	const pick = new FormatPick({ breakdown: false });
	await render(ProfileFixture, {
		code: CODE,
		deps,
		stats: new PlayerStatsView(async () => WITH_MIXED),
		series,
		pick
	});
	await expect.element(page.getByTestId('format-picker')).toBeVisible();
	return pick;
}

const tileText = () =>
	page
		.getByTestId('ratings')
		.getByRole('listitem')
		.element()
		.textContent?.replace(/\s+/g, ' ')
		.trim();
const shownStats = () =>
	page
		.getByRole('region', { name: 'Stats' })
		.getByRole('listitem')
		.element()
		.getAttribute('data-format');
const chartFormat = () => page.getByTestId('rating-chart').element().getAttribute('data-format');

describe("another player's profile format picker (frontend#408)", () => {
	it('offers only Singles and Doubles, with no second row, opening on Doubles', async () => {
		await shown();
		expect(
			page
				.getByRole('radio')
				.elements()
				.filter((radio) => radio.closest('[data-testid="format-picker"]'))
				.map((radio) => radio.textContent?.trim())
		).toEqual(['Singles', 'Doubles']);
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect.element(page.getByRole('group', { name: 'Division' })).not.toBeInTheDocument();
		await expect.poll(tileText).toMatch(/^Doubles 3\.79/);
		await expect.poll(shownStats).toBe('doubles');
		await expect.poll(chartFormat).toBe('doubles');
	});

	it('sits above the rating and moves the tile, Stats and the chart together', async () => {
		await shown();
		const picker = page.getByTestId('format-picker').element();
		const rating = page.getByRole('region', { name: 'Current rating' }).element();
		expect(picker.compareDocumentPosition(rating) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect.poll(tileText).toMatch(/^Singles 3\.05/);
		await expect.poll(shownStats).toBe('singles');
		await expect.poll(chartFormat).toBe('singles');
		await expect.element(page.getByText(/Mixed doubles|Doubles breakdown/)).not.toBeInTheDocument();
	});
});
