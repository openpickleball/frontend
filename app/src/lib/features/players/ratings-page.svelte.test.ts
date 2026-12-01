import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { FormatPick } from './format-pick.svelte.js';
import { myCode } from './my-code.svelte.js';
import { MyRatings } from './my-ratings.svelte.js';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import RatingsPage from './ratings-page.svelte';
import { STATS, formatStats } from './stats-testing.js';
import { PlayerStatsView } from './stats.svelte.js';
import type { PlayerStats, Rating, RatingChange, RatingFormat } from './types.js';

const TAMSIN = buildCode('player', '4RWN8TQ') as PlayerCode;

let made = 0;

/** Two made-up live updates in `format`, the newer on day `day` of November 2026. */
function changes(format: RatingFormat, day: number): RatingChange[] {
	return [0, 1].map((i) => ({
		format,
		kind: 'live_update',
		value: 3 + i / 10,
		reliability: 50,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: true,
		recordedAt: new Date(Date.UTC(2026, 10, day - i, 9)).toISOString(),
		match: buildCode('match', `7QK2H9WD${String(++made).padStart(3, '2')}`),
		delta: 0.1
	}));
}

/** A made-up demonstration rating. */
function rating(format: RatingFormat, value: number): Rating {
	return {
		format,
		value,
		reliability: 60,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: true,
		updatedAt: '2026-11-15T09:00:00Z',
		matchesPlayed: 12,
		lastPlayed: '2026-11-02'
	};
}

const RATINGS = [
	rating('singles', 2.95),
	rating('doubles', 3.4),
	rating('mixed_doubles', 3.42),
	rating('doubles_women', 3.31)
];
const ALL_STATS: PlayerStats = {
	demonstration: true,
	formats: [
		...STATS.formats,
		formatStats({ format: 'mixed_doubles', matchesPlayed: 7 }),
		formatStats({ format: 'doubles_women', matchesPlayed: 1 })
	]
};
// Singles changed most recently. The page still opens on Doubles > Overall.
const HISTORY = [
	...changes('singles', 14),
	...changes('doubles', 12),
	...changes('mixed_doubles', 10),
	...changes('doubles_women', 8)
];

function loaders(
	stats: PlayerStats | null = ALL_STATS,
	history: RatingChange[] = HISTORY,
	pick = new FormatPick({ division: () => 'doubles_women' })
) {
	return {
		pick,
		ratings: new MyRatings(async () => ({ demonstration: true, ratings: RATINGS })),
		series: new RatingHistorySeries(async () => ({ items: history, count: history.length })),
		stats: new PlayerStatsView(async () => stats)
	};
}

const headings = () =>
	page
		.getByRole('heading', { level: 2 })
		.elements()
		.map((h) => h.textContent?.trim());
const tile = () => page.getByTestId('ratings').getByRole('listitem');
const tileText = () => tile().element().textContent?.replace(/\s+/g, ' ').trim();
const statsRegion = () => page.getByRole('region', { name: 'Stats' });
const historyRegion = () => page.getByRole('region', { name: 'Rating history' });
const shownStats = () =>
	statsRegion().getByRole('listitem').element().getAttribute('data-format') as string;
const chartFormat = () =>
	page.getByTestId('rating-chart').element().getAttribute('data-format') as string;
const radioGroup = (name: string) => page.getByRole('group', { name });

beforeEach(() => {
	myCode.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.code = TAMSIN;
	myCode.status = 'ready';
});

afterEach(() => {
	session.reset();
});

describe('RatingsPage', () => {
	it('shows the picker, then Current rating, Stats and Rating history', async () => {
		await render(RatingsPage, loaders());
		await expect.element(page.getByTestId('format-stats')).toBeVisible();
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		expect(headings()).toEqual(['Current rating', 'Stats', 'Rating history']);
		const picker = page.getByTestId('format-picker').element();
		const first = page.getByRole('region', { name: 'Current rating' }).element();
		expect(picker.compareDocumentPosition(first) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	});

	it('loads the stats for your code', async () => {
		const asked: string[] = [];
		const parts = loaders();
		parts.stats = new PlayerStatsView(async (code) => {
			asked.push(code);
			return ALL_STATS;
		});
		await render(RatingsPage, parts);
		await expect.element(page.getByTestId('format-stats')).toBeVisible();
		expect(asked).toEqual([TAMSIN]);
	});

	it('links to the Rating history page from the title row of its section', async () => {
		await render(RatingsPage, loaders());
		const link = historyRegion().getByRole('link', { name: 'See what changed each rating' });
		await expect.element(link).toHaveAttribute('href', '/ratings/history');
		// In the title row, before the chart.
		const chart = historyRegion().getByTestId('rating-chart');
		await expect.element(chart).toBeVisible();
		expect(
			link.element().compareDocumentPosition(chart.element()) & Node.DOCUMENT_POSITION_FOLLOWING
		).toBeTruthy();
		await page.getByRole('radio', { name: 'Mixed' }).click();
		await expect.element(link).toHaveAttribute('href', '/ratings/history?format=mixed_doubles');
	});

	it('leaves Stats out, with no word about why, when the stats are hidden (404)', async () => {
		await render(RatingsPage, loaders(null));
		await expect.element(page.getByTestId('rating-chart')).toBeVisible();
		expect(headings()).toEqual(['Current rating', 'Rating history']);
	});

	it('says so under Rating history, with no link, when nothing has changed the ratings', async () => {
		await render(RatingsPage, loaders(ALL_STATS, []));
		await expect
			.element(historyRegion().getByText(/^Nothing has changed your ratings yet\./))
			.toBeVisible();
		expect(headings()).toEqual(['Current rating', 'Stats', 'Rating history']);
		await expect
			.element(page.getByRole('link', { name: 'See what changed each rating' }))
			.not.toBeInTheDocument();
		await expect.element(page.getByTestId('rating-chart')).not.toBeInTheDocument();
	});
});

describe('RatingsPage format picker (frontend#408)', () => {
	it('opens on Doubles > Overall, and that drives the tile, Stats and the chart', async () => {
		await render(RatingsPage, loaders());
		await expect.element(page.getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect.element(page.getByRole('radio', { name: 'Overall' })).toBeChecked();
		await expect.poll(tileText).toMatch(/^Doubles 3\.40/);
		expect(tile().elements()).toHaveLength(1);
		await expect.poll(shownStats).toBe('doubles');
		await expect.poll(chartFormat).toBe('doubles');
	});

	it('shows row two only with Doubles: Overall, Mixed and your own division', async () => {
		await render(RatingsPage, loaders());
		const division = radioGroup('Division');
		await expect.element(division).toBeVisible();
		expect(
			division
				.getByRole('radio')
				.elements()
				.map((radio) => radio.textContent?.trim())
		).toEqual(['Overall', 'Mixed', "Women's"]);
		await page.getByRole('radio', { name: 'Singles' }).click();
		await expect.element(division).not.toBeInTheDocument();
		expect(page.getByRole('radiogroup').elements()).toHaveLength(2);
	});

	it('leaves the division out when your details have none', async () => {
		await render(RatingsPage, loaders(ALL_STATS, HISTORY, new FormatPick()));
		await expect.element(radioGroup('Division')).toBeVisible();
		expect(
			radioGroup('Division')
				.getByRole('radio')
				.elements()
				.map((radio) => radio.textContent?.trim())
		).toEqual(['Overall', 'Mixed']);
	});

	it('moves the tile, Stats and the chart together on each pick', async () => {
		await render(RatingsPage, loaders());
		await expect.poll(chartFormat).toBe('doubles');
		const cases: [string, RatingFormat, RegExp][] = [
			['Singles', 'singles', /^Singles 2\.95/],
			['Doubles', 'doubles', /^Doubles 3\.40/],
			['Mixed', 'mixed_doubles', /^Mixed doubles 3\.42/],
			["Women's", 'doubles_women', /^Women's doubles 3\.31/]
		];
		for (const [name, format, text] of cases) {
			await page.getByRole('radio', { name, exact: true }).click();
			await expect.poll(tileText).toMatch(text);
			await expect.poll(shownStats).toBe(format);
			await expect.poll(chartFormat).toBe(format);
		}
		// Back to Doubles keeps the doubles rating picked last.
		await page.getByRole('radio', { name: 'Singles' }).click();
		await page.getByRole('radio', { name: 'Doubles' }).click();
		await expect.poll(chartFormat).toBe('doubles_women');
	});

	it('moves with the arrow keys', async () => {
		await render(RatingsPage, loaders());
		const doubles = page.getByRole('radio', { name: 'Doubles' });
		await expect.element(doubles).toBeChecked();
		(doubles.element() as HTMLElement).focus();
		await userEvent.keyboard('{ArrowLeft}');
		await expect.element(page.getByRole('radio', { name: 'Singles' })).toBeChecked();
		await expect.poll(chartFormat).toBe('singles');
	});

	it('says so when the picked format has no rating, stats or rating change', async () => {
		const pick = new FormatPick({ division: () => 'doubles_women' });
		const parts = loaders(STATS, changes('singles', 12), pick);
		parts.ratings = new MyRatings(async () => ({
			demonstration: true,
			ratings: [rating('singles', 2.95)]
		}));
		await render(RatingsPage, parts);
		await page.getByRole('radio', { name: 'Mixed' }).click();
		await expect
			.element(page.getByText("You don't have a Mixed doubles rating yet."))
			.toBeVisible();
		await expect
			.element(statsRegion().getByText('No counted Mixed doubles matches yet.'))
			.toBeVisible();
		await expect
			.element(historyRegion().getByText('No Mixed doubles rating changes yet.'))
			.toBeVisible();
		await expect.element(page.getByTestId('rating-chart')).not.toBeInTheDocument();
	});

	it('caps the one tile at a paragraph width', async () => {
		await page.viewport(1280, 900);
		await render(RatingsPage, loaders());
		await expect.element(tile()).toBeVisible();
		// max-w-md: 28rem.
		expect(tile().element().getBoundingClientRect().width).toBeLessThanOrEqual(448);
	});
});

describe('RatingsPage chart', () => {
	it('switches between Chart and Table, and has no Show as table button', async () => {
		await render(RatingsPage, loaders());
		const view = historyRegion().getByRole('group', { name: 'Show as' });
		await expect.element(view.getByRole('radio', { name: 'Chart' })).toBeChecked();
		await expect.element(historyRegion().getByTestId('rating-chart')).toBeVisible();
		await view.getByRole('radio', { name: 'Table' }).click();
		await expect.element(historyRegion().getByRole('table')).toBeVisible();
		await expect.element(historyRegion().getByTestId('rating-chart')).not.toBeInTheDocument();
		await expect
			.element(page.getByRole('button', { name: /Show as table/ }))
			.not.toBeInTheDocument();
		await view.getByRole('radio', { name: 'Chart' }).click();
		await expect.element(historyRegion().getByTestId('rating-chart')).toBeVisible();
	});

	it('shows no reliability line above the chart', async () => {
		await render(RatingsPage, loaders());
		await expect.element(historyRegion().getByTestId('rating-chart')).toBeVisible();
		await expect.element(page.getByTestId('chart-removed')).not.toBeInTheDocument();
		expect(historyRegion().element().textContent).not.toContain('Reliability');
	});
});
