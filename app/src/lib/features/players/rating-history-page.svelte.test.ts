import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { session } from '#lib/features/auth/index.js';
import { FormatPick } from './format-pick.svelte.js';
import { myCode } from './my-code.svelte.js';
import RatingHistoryPage from './rating-history-page.svelte';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange, RatingFormat } from './types.js';

const TAMSIN = buildCode('player', '4RWN8TQ') as PlayerCode;

/** A made-up change on day `day` of November 2026. */
function change(format: RatingFormat, day: number, more: Partial<RatingChange> = {}): RatingChange {
	return {
		format,
		kind: 'live_update',
		value: 3 + day / 100,
		reliability: 50,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: true,
		recordedAt: new Date(Date.UTC(2026, 10, day, 9)).toISOString(),
		match: null,
		delta: 0.01,
		...more
	};
}

// Newest first, as the backend sends it. Seven doubles changes, so two pages, and others between.
const CHANGES: RatingChange[] = [
	change('singles', 28),
	change('doubles', 27),
	change('doubles', 26, { kind: 'replay', delta: null }),
	change('mixed_doubles', 25),
	change('doubles', 24),
	change('doubles', 23),
	change('doubles', 22),
	change('doubles_women', 21, { kind: 'removed', delta: null }),
	change('doubles', 20),
	change('doubles', 19)
];

function parts(pick = new FormatPick({ division: () => 'doubles_women' })) {
	return {
		pick,
		series: new RatingHistorySeries(async (_code, offset, limit) => ({
			items: CHANGES.slice(offset, offset + limit),
			count: CHANGES.length
		}))
	};
}

const rows = () => page.getByTestId('rating-history').getByRole('listitem');
const range = () => page.getByTestId('rating-history-range');

beforeEach(() => {
	myCode.reset();
	session.apply({ status: 'signed_in', email: 'player@example.com' });
	myCode.code = TAMSIN;
	myCode.status = 'ready';
});

afterEach(() => {
	session.reset();
});

describe('RatingHistoryPage (frontend#408)', () => {
	it('has a back link to Home and the title, and names Doubles with no pick', async () => {
		await render(RatingHistoryPage, parts());
		await expect
			.element(page.getByRole('link', { name: 'Home', exact: true }))
			.toHaveAttribute('href', '/');
		await expect
			.element(page.getByRole('heading', { level: 1, name: 'Rating history' }))
			.toBeVisible();
		await expect.element(page.getByTestId('history-format')).toHaveTextContent('Doubles');
		await expect.element(range()).toHaveTextContent('1–5 of 7');
	});

	it('has no format picker', async () => {
		await render(RatingHistoryPage, parts());
		await expect.element(range()).toBeVisible();
		await expect.element(page.getByRole('radio')).not.toBeInTheDocument();
		await expect.element(page.getByText('Format', { exact: true })).not.toBeInTheDocument();
	});

	it.each([
		['singles', 'Singles'],
		['doubles', 'Doubles'],
		['mixed_doubles', 'Mixed doubles'],
		['doubles_women', "Women's doubles"],
		['doubles_men', "Men's doubles"]
	] as const)('names %s under the title', async (format, name) => {
		const pick = new FormatPick({
			format,
			division: () => (format === 'doubles_men' || format === 'doubles_women' ? format : null)
		});
		await render(RatingHistoryPage, parts(pick));
		await expect.element(page.getByTestId('history-format')).toHaveTextContent(name);
	});

	it("lists only the picked format's changes, newest first, five to a page", async () => {
		await render(RatingHistoryPage, parts());
		await expect.element(range()).toHaveTextContent('1–5 of 7');
		await page.getByRole('button', { name: 'Older' }).click();
		await expect.element(range()).toHaveTextContent('6–7 of 7');
	});

	it('lists a singles pick alone', async () => {
		await render(RatingHistoryPage, parts(new FormatPick({ format: 'singles' })));
		await expect.poll(() => rows().elements()).toHaveLength(1);
	});

	it('keeps the pick in the back link', async () => {
		const pick = new FormatPick({ format: 'doubles_women', division: () => 'doubles_women' });
		await render(RatingHistoryPage, parts(pick));
		await expect
			.element(page.getByRole('link', { name: 'Home', exact: true }))
			.toHaveAttribute('href', '/?format=doubles_women');
		await expect.poll(() => rows().elements()).toHaveLength(1);
		await expect.poll(() => rows().first().element().textContent).toContain('Removed');
	});

	it('says so in the picked format when it has no change', async () => {
		const pick = new FormatPick({ format: 'mixed_doubles' });
		const shown = parts(pick);
		shown.series = new RatingHistorySeries(async () => ({ items: [], count: 0 }));
		await render(RatingHistoryPage, shown);
		await expect
			.element(page.getByText('Nothing has changed your Mixed doubles rating yet.'))
			.toBeVisible();
	});

	it('says when it shows only the latest 500 changes', async () => {
		const series = new RatingHistorySeries(async (_code, offset) => ({
			items: Array.from({ length: 100 }, (_, i) =>
				change('doubles', 1, {
					recordedAt: new Date(Date.UTC(2026, 0, 1) - (offset + i) * 864e5).toISOString()
				})
			),
			count: 640
		}));
		await render(RatingHistoryPage, { ...parts(), series });
		await expect.element(page.getByText('Showing the latest 500 changes.')).toBeVisible();
	});
});
