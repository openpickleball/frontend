import { describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode } from '#lib/domain/index.js';
import { FormatPick } from './format-pick.svelte.js';
import { answer, none } from './group-standing-testing.js';
import { GroupStandingView } from './group-standing-view.svelte.js';
import ProfileFixture from './player-profile-picker-fixture.test.svelte';
import type { PlayerProfileDeps } from './player-profile.svelte.js';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import { STATS } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';
import type { PlayerRatings, Rating } from './types.js';

// Where you stand on Insights (frontend#366): only where the page asks for it (your own page as
// you see it), right after the picker and before the rating history, for the picked format.
// Made-up player and numbers.

const CODE = 'P-9HJD-3XKB';
const OREN = buildCode('player', '9HJD3XK');

function rating(format: Rating['format'], percentile: number | null): Rating {
	return {
		format,
		value: 3.5,
		reliability: 70,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		updatedAt: '2026-11-17T09:00:00Z',
		matchesPlayed: 30,
		lastPlayed: '2026-11-17',
		percentile
	};
}

const RATINGS: PlayerRatings = {
	demonstration: true,
	ratings: [rating('doubles', 64), rating('singles', null)]
};

const deps: PlayerProfileDeps = {
	fetchProfile: async (code) => ({
		code,
		displayName: 'Oren Quill',
		city: null,
		region: null,
		genderDivision: 'mens',
		age: null,
		picture: null
	}),
	engineVersion: async () => null,
	fetchRatings: async () => RATINGS
};

async function shown(standing: GroupStandingView | false = new GroupStandingView()) {
	const series = new RatingHistorySeries(async () => ({ items: [], count: 0 }));
	await series.load(OREN);
	await render(ProfileFixture, {
		code: CODE,
		deps,
		stats: new PlayerStatsView(async () => STATS),
		series,
		pick: new FormatPick(),
		standing
	});
	await expect.element(page.getByTestId('format-picker')).toBeVisible();
	await expect.element(page.getByTestId('player-rating-history')).toBeInTheDocument();
}

const standing = () => page.getByRole('region', { name: 'Where you stand', exact: true });
const heading = () => page.getByRole('heading', { name: 'Where you stand' });

describe('Where you stand on Insights', () => {
	it('shows right after the picker and before the rating history', async () => {
		await shown();
		await expect.element(standing()).toBeVisible();
		const picker = page.getByTestId('format-picker').element();
		const section = standing().element();
		const history = page.getByTestId('player-rating-history').element();
		expect(picker.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
		expect(
			section.compareDocumentPosition(history) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
	});

	it('is not there when the page does not ask for it, with the same ratings', async () => {
		await shown(false);
		expect(heading().elements()).toHaveLength(0);
	});

	it('stays on Singles, with no percentile, while there is an answer for your groups', async () => {
		const groups = new GroupStandingView(async (format) =>
			answer(none('not_established'), none('not_established'), { format })
		);
		await groups.load(OREN, 'singles');
		await shown(groups);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect.element(page.getByTestId('player-standing')).not.toBeInTheDocument();
		await expect
			.element(standing().getByText('You need a settled singles rating to see this.'))
			.toBeVisible();
	});

	it('follows the pick with no answer for your groups: gone on Singles, with no percentile, and back on Doubles', async () => {
		await shown();
		await expect.element(standing()).toBeVisible();
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect.element(heading()).not.toBeInTheDocument();
		await page.getByRole('radio', { name: 'Doubles' }).click();
		await expect.element(standing()).toBeVisible();
	});
});
