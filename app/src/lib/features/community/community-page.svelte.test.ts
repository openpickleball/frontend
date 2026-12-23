import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { FormatPick, myCode } from '#lib/features/players/index.js';
import { COMMUNITY_INSIGHTS } from '#lib/mocks/community.js';
import { PREDICTION_RESULTS } from '#lib/mocks/predictions.js';
import CommunityPage from './community-page.svelte';
import { toMatchCharts } from './match-charts.js';
import { toPredictionResults } from './predictions.js';
import { toRatingSpreads } from './rating-spread.js';
import type { OwnRatings } from './types.js';

const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;
const trail = () => page.getByRole('navigation', { name: 'Breadcrumb' });
const never = () => new Promise<never>(() => {});
const pickOf = (format: string | null) => new FormatPick({ format });
const spreads = async () => toRatingSpreads(COMMUNITY_INSIGHTS);
const spread = () => page.getByRole('region', { name: 'How ratings are spread' });
const YOURS = 'Your doubles rating is in the 3.0 to 3.5 range';
const RATINGS: OwnRatings = {
	ratings: [
		{
			format: 'doubles',
			value: 3.41,
			reliability: 66,
			reliabilityLevel: 'reliable',
			established: true,
			demonstration: true,
			updatedAt: '2026-12-20T09:00:00Z',
			matchesPlayed: 40,
			lastPlayed: '2026-12-19',
			percentile: null
		}
	],
	demonstration: true
};

beforeEach(() => myCode.reset());

afterEach(async () => {
	await cleanup();
	myCode.reset();
});

describe('CommunityPage', () => {
	it('has its title, what it holds, and the way to How community stats work', async () => {
		await render(CommunityPage, {
			pick: pickOf(null),
			fetchSpreads: never,
			fetchOwnRatings: never,
			fetchPredictions: never,
			fetchCharts: never,
			readCode: never
		});
		await expect.element(page.getByRole('heading', { level: 1, name: 'Community' })).toBeVisible();
		await expect
			.element(
				page.getByText(
					"Charts about OPEN as a whole. No chart names a player. Some count OPEN's players, and some count matches."
				)
			)
			.toBeVisible();
		await expect
			.element(page.getByRole('link', { name: 'How community stats work' }))
			.toHaveAttribute('href', '/community-stats');
		expect(
			page
				.getByRole('heading', { level: 2 })
				.elements()
				.map((heading) => heading.textContent)
		).toEqual(['How ratings are spread', 'How our predictions turned out', 'Matches in OPEN']);
	});

	it.each([
		[null, ''],
		['singles', '?format=singles'],
		['nonsense', '']
	])('goes back to your own Insights with the pick %s', async (format, query) => {
		myCode.code = CODE;
		myCode.status = 'ready';
		await render(CommunityPage, {
			pick: pickOf(format),
			fetchSpreads: never,
			fetchOwnRatings: never,
			fetchPredictions: never,
			fetchCharts: never,
			readCode: never
		});
		await expect.element(trail().getByRole('link', { name: 'Home' })).toHaveAttribute('href', '/');
		await expect
			.element(trail().getByRole('link', { name: 'Insights' }))
			.toHaveAttribute('href', `/players/${CODE}/insights${query}`);
		expect(trail().element().querySelector('[aria-current="page"]')?.textContent?.trim()).toBe(
			'Community'
		);
	});

	it('holds the place of Insights until the code is read', async () => {
		const read = Promise.withResolvers<string | null>();
		await render(CommunityPage, {
			pick: pickOf(null),
			fetchSpreads: never,
			fetchOwnRatings: never,
			fetchPredictions: never,
			fetchCharts: never,
			readCode: () => read.promise
		});
		await expect.element(trail()).toBeVisible();
		expect(trail().element().querySelector('[data-slot="skeleton"]')).not.toBeNull();
		read.resolve(CODE);
		await expect
			.element(trail().getByRole('link', { name: 'Insights' }))
			.toHaveAttribute('href', `/players/${CODE}/insights`);
		expect(trail().element().querySelector('[data-slot="skeleton"]')).toBeNull();
	});

	it('leaves Insights out for an account with no player', async () => {
		await render(CommunityPage, {
			pick: pickOf(null),
			fetchSpreads: never,
			fetchOwnRatings: never,
			fetchPredictions: never,
			fetchCharts: never,
			readCode: async () => null
		});
		await expect
			.poll(() =>
				trail()
					.getByRole('listitem')
					.elements()
					.map((step) => step.textContent?.trim())
			)
			.toEqual(['Home', 'Community']);
	});

	it('keeps each stat when another fails', async () => {
		const fails = () => Promise.reject(new Error('made up'));
		const works = {
			fetchSpreads: spreads,
			fetchOwnRatings: async () => RATINGS,
			fetchPredictions: async () => toPredictionResults(PREDICTION_RESULTS),
			fetchCharts: async () => toMatchCharts(COMMUNITY_INSIGHTS),
			readCode: async () => CODE
		};
		const shown = [
			['fetchSpreads', "How ratings are spread didn't load.", 'rating-spread'],
			['fetchPredictions', "The prediction results didn't load.", 'prediction-chart'],
			['fetchCharts', "The match charts didn't load.", 'count-bars']
		];
		for (const [failing, words] of shown) {
			await render(CommunityPage, { ...works, pick: pickOf(null), [failing]: fails });
			await expect.element(page.getByText(words)).toBeVisible();
			for (const [seam, , chart] of shown) {
				if (seam === failing) expect(page.getByTestId(chart).elements()).toHaveLength(0);
				else await expect.element(page.getByTestId(chart).first()).toBeVisible();
			}
			await cleanup();
		}
	});

	it('has one switcher, which only the spread and the way back follow', async () => {
		const pick = pickOf(null);
		await render(CommunityPage, {
			pick,
			fetchSpreads: spreads,
			fetchOwnRatings: async () => RATINGS,
			fetchPredictions: async () => toPredictionResults(PREDICTION_RESULTS),
			fetchCharts: async () => toMatchCharts(COMMUNITY_INSIGHTS),
			readCode: async () => CODE
		});
		await expect.element(spread().getByText(YOURS, { exact: false })).toBeVisible();
		await expect.element(page.getByTestId('count-bars').first()).toBeVisible();
		await expect.element(page.getByTestId('prediction-chart')).toBeVisible();
		const others = () =>
			['How our predictions turned out', 'Matches in OPEN'].map(
				(name) => page.getByRole('region', { name }).element().textContent
			);
		const before = others();
		const picker = page.getByRole('group', { name: 'Format', exact: true });
		expect(picker.elements()).toHaveLength(1);
		await picker.getByText('Singles').click();
		await expect
			.element(spread().getByText("You don't have a singles rating yet.", { exact: true }))
			.toBeVisible();
		expect(pick.format).toBe('singles');
		expect(others()).toEqual(before);
		await expect
			.element(trail().getByRole('link', { name: 'Insights' }))
			.toHaveAttribute('href', `/players/${CODE}/insights?format=singles`);
	});

	it('reads the code once, for the trail and for your place', async () => {
		const readCode = vi.fn(async () => CODE);
		const fetchOwnRatings = vi.fn(async () => RATINGS);
		await render(CommunityPage, {
			pick: pickOf(null),
			fetchSpreads: spreads,
			fetchOwnRatings,
			fetchPredictions: never,
			fetchCharts: never,
			readCode
		});
		await expect.element(spread().getByText(YOURS, { exact: false })).toBeVisible();
		await expect.element(trail().getByRole('link', { name: 'Insights' })).toBeVisible();
		expect(readCode).toHaveBeenCalledTimes(1);
		expect(fetchOwnRatings.mock.calls).toEqual([[CODE]]);
	});

	it('reads no code when the app knows it', async () => {
		myCode.code = CODE;
		myCode.status = 'ready';
		const readCode = vi.fn(never);
		await render(CommunityPage, {
			pick: pickOf(null),
			fetchSpreads: spreads,
			fetchOwnRatings: async () => RATINGS,
			fetchPredictions: never,
			fetchCharts: never,
			readCode
		});
		await expect.element(spread().getByText(YOURS, { exact: false })).toBeVisible();
		expect(readCode).not.toHaveBeenCalled();
	});

	it('asks for the code again on Try again, and the trail takes it too', async () => {
		const readCode = vi
			.fn<() => Promise<string | null>>()
			.mockRejectedValueOnce(new Error('made up'))
			.mockResolvedValue(CODE);
		await render(CommunityPage, {
			pick: pickOf(null),
			fetchSpreads: spreads,
			fetchOwnRatings: async () => RATINGS,
			fetchPredictions: never,
			fetchCharts: never,
			readCode
		});
		await expect
			.element(trail().getByRole('link', { name: 'Insights' }))
			.toHaveAttribute('href', '/ratings/history');
		await spread().getByRole('button', { name: 'Try again' }).click();
		await expect.element(spread().getByText(YOURS, { exact: false })).toBeVisible();
		await expect
			.element(trail().getByRole('link', { name: 'Insights' }))
			.toHaveAttribute('href', `/players/${CODE}/insights`);
		expect(readCode).toHaveBeenCalledTimes(2);
	});

	it('uses a code the app finds out while its own read fails', async () => {
		const read = Promise.withResolvers<string | null>();
		await render(CommunityPage, {
			pick: pickOf(null),
			fetchSpreads: spreads,
			fetchOwnRatings: async () => RATINGS,
			fetchPredictions: never,
			fetchCharts: never,
			readCode: () => read.promise
		});
		await expect.element(spread()).toBeVisible();
		myCode.code = CODE;
		await expect.element(trail().getByRole('link', { name: 'Insights' })).toBeVisible();
		read.reject(new Error('made up'));
		await expect.element(spread().getByText(YOURS, { exact: false })).toBeVisible();
	});
});
