import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError, type AppErrorKind } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { FormatHistory } from './format-history.svelte.js';
import RatingHistory from './rating-history.svelte';
import { RatingHistorySeries, type SeriesFetcher } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;

let made = 0;

/** A made-up singles change, each on its own minute so none is taken for a repeat. */
function change(more: Partial<RatingChange>): RatingChange {
	made++;
	return {
		format: 'singles',
		kind: 'live_update',
		value: 3.05,
		reliability: 72,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: `2026-11-15T12:${String(60 - made).padStart(2, '0')}:00Z`,
		match: null,
		delta: null,
		...more
	};
}

// Newest first: a live update with no match the viewer can open, a recount, a removal, more.
const CHANGES: RatingChange[] = [
	change({ value: 3.42, reliability: 65.4 }),
	change({ kind: 'replay', value: 3.31 }),
	change({ kind: 'removed', value: 2.95, reliability: 12, recordedAt: '2026-11-14T12:00:00Z' }),
	change({ value: 3.38 }),
	change({ value: 3.4 }),
	change({ value: 3.28 }),
	change({ value: 2.9 })
];

/** The whole history over `changes`, as the backend pages it. */
function pages(changes: RatingChange[]): SeriesFetcher {
	return async (_code, offset, limit) => ({
		items: changes.slice(offset, offset + limit),
		count: changes.length
	});
}

async function shown(fetch: SeriesFetcher, offset = 0, empty?: string) {
	const series = new RatingHistorySeries(fetch);
	await series.load(CODE);
	const history = new FormatHistory(series, () => 'singles');
	history.show(offset);
	const onpage = vi.fn((next: number) => history.show(next));
	const screen = await render(RatingHistory, { history, onpage, empty });
	return { screen, history, onpage };
}

function failing(kind: AppErrorKind): SeriesFetcher {
	return async () => {
		throw new AppError({ kind, status: 500, code: kind, message: 'Failed.', fields: {} });
	};
}

/** An element's text with its white space collapsed, as a reader hears it. */
function textOf(element: Element): string {
	return (element.textContent ?? '').replace(/\s+/g, ' ').trim();
}

describe('RatingHistory', () => {
	it('lists each change with what happened, the day, why, the numbers and no label of its own', async () => {
		const { screen } = await shown(pages(CHANGES));
		const list = screen.getByTestId('rating-history');
		await expect.element(list).toBeVisible();
		expect(list.getByRole('listitem').elements()).toHaveLength(5);
		const first = textOf(list.getByRole('listitem').first().element());
		expect(first).toMatch(/^After a match 15 Nov 2026/);
		expect(first).not.toMatch(/Rating after|Reliability: 65 out of 100/);
		expect(list.getByText('Demonstration', { exact: true }).elements()).toHaveLength(0);
		expect(screen.container.textContent).not.toMatch(/external rating/);
		expect(screen.container.textContent).not.toMatch(/OPEN rating|replay|engine/i);
	});

	it('ends each row with the level the backend sent, never the number, and none on a removal', async () => {
		const { screen } = await shown(pages(CHANGES));
		const list = screen.getByTestId('rating-history');
		await expect.element(list).toBeVisible();
		const rows = list.getByRole('listitem').elements();
		const meter = (row: Element) =>
			row.querySelector('[data-slot="reliability-meter"]')?.getAttribute('aria-label') ?? null;
		expect(meter(rows[0])).toBe('Reliability: Reliable');
		expect(meter(rows[2])).toBeNull();
		expect(textOf(rows[0])).not.toMatch(/\b65\b|out of 100|accura|trust|confiden/i);
	});

	it('names no format: the page picked it', async () => {
		const { screen } = await shown(pages(CHANGES));
		await expect.element(screen.getByTestId('rating-history')).toBeVisible();
		expect(screen.container.textContent).not.toContain('Singles');
	});

	it('keeps its top line on its own, and drops it right under a section title', async () => {
		const { screen } = await shown(pages(CHANGES));
		expect(screen.getByTestId('rating-history').element().classList).toContain('border-t');
		screen.unmount();
		const series = new RatingHistorySeries(pages(CHANGES));
		await series.load(CODE);
		const history = new FormatHistory(series, () => 'singles');
		const under = await render(RatingHistory, { history, onpage: () => {}, underTitle: true });
		expect(under.getByTestId('rating-history').element().classList).not.toContain('border-t');
	});

	it('titles a recount and a removal with what happened, says why, and ends each in its icon', async () => {
		const { screen } = await shown(pages(CHANGES));
		const recount = screen.getByRole('listitem').nth(1).element();
		const removal = screen.getByRole('listitem').nth(2).element();
		expect(textOf(recount)).toMatch(
			/^Recounted 15 Nov 2026 All matches were counted again, for example after a match was changed or recorded late\./
		);
		expect(textOf(recount)).not.toMatch(/Rating after|Reliability: 3/);
		expect(textOf(removal)).toBe(
			'Removed 14 Nov 2026 All matches were counted again and this rating no longer applies.'
		);
		const icon = (row: Element) =>
			row.querySelector('[data-testid="row-icon"]')?.getAttribute('data-kind');
		expect(icon(recount)).toBe('replay');
		expect(icon(removal)).toBe('removed');
		expect(icon(screen.getByRole('listitem').first().element())).toBeUndefined();
	});

	it('pages with Newer and Older', async () => {
		const { screen, onpage } = await shown(pages(CHANGES));
		const newer = screen.getByRole('button', { name: 'Newer' });
		const older = screen.getByRole('button', { name: 'Older' });
		await expect.element(screen.getByTestId('rating-history-range')).toHaveTextContent('1–5 of 7');
		await expect.element(newer).toBeDisabled();
		await older.click();
		expect(onpage).toHaveBeenLastCalledWith(5);
		await expect.element(screen.getByTestId('rating-history-range')).toHaveTextContent('6–7 of 7');
		expect(screen.getByRole('listitem').elements()).toHaveLength(2);
		await expect.element(older).toBeDisabled();
		await newer.click();
		expect(onpage).toHaveBeenLastCalledWith(0);
		await expect.element(screen.getByTestId('rating-history-range')).toHaveTextContent('1–5 of 7');
	});

	it('shows no page controls when everything fits on one page', async () => {
		const { screen } = await shown(pages(CHANGES.slice(0, 2)));
		await expect.element(screen.getByTestId('rating-history')).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Older' })).not.toBeInTheDocument();
	});

	it('says so when nothing has changed the ratings yet, in the words it is given', async () => {
		const { screen } = await shown(pages([]));
		await expect.element(screen.getByText(/Nothing has changed your ratings yet/)).toBeVisible();
		await expect
			.element(screen.getByText(/They change after your matches that count\./))
			.toBeVisible();
		screen.unmount();
		const again = await shown(pages([]), 0, 'Nothing has changed your Singles rating yet.');
		await expect
			.element(again.screen.getByText('Nothing has changed your Singles rating yet.'))
			.toBeVisible();
	});

	it('reads plainly, not as an error, when the history is not there to show (404)', async () => {
		const { screen } = await shown(async () => null);
		await expect.element(screen.getByText('There is no rating history to show.')).toBeVisible();
		await expect.element(screen.getByRole('alert')).not.toBeInTheDocument();
	});

	it('offers to go back to the newest from a page past the end', async () => {
		const { screen, onpage } = await shown(pages(CHANGES.slice(0, 3)), 10);
		await screen.getByRole('button', { name: 'Back to the newest' }).click();
		expect(onpage).toHaveBeenLastCalledWith(0);
	});

	it('offers Try again when the history fails to load', async () => {
		let calls = 0;
		const fetch: SeriesFetcher = async (code, offset, limit) => {
			calls++;
			if (calls === 1) return failing('server')(code, offset, limit);
			return pages(CHANGES)(code, offset, limit);
		};
		const { screen } = await shown(fetch);
		await expect.element(screen.getByText("Your rating history didn't load.")).toBeVisible();
		await expect.element(screen.getByText(/Something went wrong on our side/)).toBeVisible();
		await screen.getByRole('button', { name: 'Try again' }).click();
		await expect.element(screen.getByTestId('rating-history')).toBeVisible();
		expect(calls).toBe(2);
	});

	it('says when the player is offline', async () => {
		const { screen } = await shown(failing('network'));
		await expect.element(screen.getByText("You're offline.")).toBeVisible();
		await expect.element(screen.getByRole('button', { name: 'Try again' })).toBeVisible();
	});
});
