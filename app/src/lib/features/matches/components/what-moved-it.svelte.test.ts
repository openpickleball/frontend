import { describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import '../../../../routes/layout.css'; // eslint-disable-line boundaries/dependencies -- a layout test needs the app styles
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import {
	FormatHistory,
	RatingHistorySeries,
	type RatingChange
} from '#lib/features/players/index.js';
import { MovedMatches, type MovedMatchFetch } from '../moved-matches.svelte.js';
import { TAMSIN, games, sampleMatch } from '../testing.js';
import WhatMovedIt from './what-moved-it.svelte';

const code = (random: string) => buildCode('match', random) as MatchCode;
const NEWEST = code('7QK2H9WD3NF');
const OLDER = code('3FTB8ZRMK6P');
const OLDEST = code('X4NC2GHJ9VQ');

function change(more: Partial<RatingChange>): RatingChange {
	return {
		format: 'mixed_doubles',
		kind: 'live_update',
		value: 3.42,
		reliability: 65,
		importedReliability: null,
		established: true,
		provisional: false,
		demonstration: true,
		recordedAt: '2026-11-17T09:00:00Z',
		match: null,
		delta: null,
		...more
	};
}

// Made up, newest first. In mixed doubles: two matches, a recount and a removal, then two more
// matches, the last on page 2. A singles change between them is in another format, so it is left
// out.
const CHANGES: RatingChange[] = [
	change({ match: NEWEST, delta: 0.04 }),
	change({ kind: 'replay', value: 3.31, reliability: 40, recordedAt: '2026-11-16T09:00:00Z' }),
	change({ match: OLDEST, format: 'singles', delta: 0.03, value: 2.9 }),
	change({ match: OLDER, delta: -0.05, value: 3.38, reliability: 60 }),
	change({ kind: 'removed', value: 2.95, reliability: 12, recordedAt: '2026-11-15T09:00:00Z' }),
	change({ match: NEWEST, delta: 0.02, value: 3.5 }),
	change({ match: OLDEST, delta: 0.01, value: 3.0, reliability: 8 })
];

// Tamsin played on side B in the newest, so her points come second as recorded.
const MATCHES: Record<string, Match> = {
	[NEWEST]: sampleMatch({
		code: NEWEST,
		status: 'confirmed',
		viewerSide: 'b',
		playedOn: '2026-11-14',
		games: games([11, 7], [9, 11], [11, 4])
	}),
	[OLDER]: sampleMatch({
		code: OLDER,
		status: 'confirmed',
		viewerSide: 'a',
		playedOn: '2026-11-12',
		games: games([11, 5], [11, 6])
	}),
	[OLDEST]: sampleMatch({
		code: OLDEST,
		status: 'confirmed',
		format: 'singles',
		viewerSide: 'a',
		playedOn: '2026-11-07',
		games: games([11, 9])
	})
};

const serveMatches: MovedMatchFetch = async (asked) => MATCHES[asked];

async function shown(fetch: MovedMatchFetch = serveMatches) {
	const series = new RatingHistorySeries(async (_code, offset, limit) => ({
		items: CHANGES.slice(offset, offset + limit),
		count: CHANGES.length
	}));
	await series.load(TAMSIN);
	const history = new FormatHistory(series, () => 'mixed_doubles');
	const onpage = vi.fn((next: number) => history.show(next));
	const reads = new MovedMatches(fetch);
	const screen = await render(WhatMovedIt, { history, onpage, reads });
	return { screen, history, onpage };
}

const list = () => page.getByTestId('rating-history');
/**
 * What a row draws for the eye, with its white space collapsed. The drawn part is hidden from
 * screen readers, which read the link's name instead.
 */
const drawn = (link: { element: () => Element }) =>
	link.element().querySelector('[aria-hidden="true"]')?.textContent?.replace(/\s+/g, ' ').trim();
const rowLinks = () => list().getByRole('link');

describe('WhatMovedIt', () => {
	it('makes each change a match caused one link to that match', async () => {
		await shown();
		await expect.poll(() => rowLinks().elements()).toHaveLength(3);
		expect(
			rowLinks()
				.elements()
				.map((link) => link.getAttribute('href'))
		).toEqual([`/matches/${NEWEST}`, `/matches/${OLDER}`, `/matches/${NEWEST}`]);
	});

	it('shows the format, the day it was played, the score from her side, the change and the rating', async () => {
		await shown();
		const newest = page.getByRole('link', {
			name: 'Mixed doubles, played 14 Nov 2026, 7-11, 11-9, 4-11. Change +0.04, rating after 3.42, reliability 65 out of 100. Demonstration.'
		});
		await expect.element(newest).toBeVisible();
		await expect.poll(() => drawn(newest)).toMatch(/Played 14 Nov 2026/);
		await expect.poll(() => drawn(newest)).toMatch(/7-11, 11-9, 4-11/);
		await expect.poll(() => drawn(newest)).toMatch(/\+0\.04/);
		await expect.poll(() => drawn(newest)).toMatch(/Reliability: 65 out of 100/);
		await expect.poll(() => drawn(newest)).toMatch(/Demonstration/);
		// A drop reads with a real minus sign.
		await expect
			.poll(() => drawn(page.getByRole('link', { name: /^Mixed doubles, played 12 Nov 2026/ })))
			.toMatch(/−0\.05/);
	});

	it('lists only the format it is given', async () => {
		await shown();
		await expect.poll(() => rowLinks().elements()).toHaveLength(3);
		expect(list().element().textContent).not.toContain('Singles');
		expect(list().getByRole('listitem').elements()).toHaveLength(5);
	});

	it('keeps a recount and a removal as plain rows that say what happened and why', async () => {
		await shown();
		await expect.poll(() => rowLinks().elements()).toHaveLength(3);
		const items = list().getByRole('listitem').elements();
		expect(items).toHaveLength(5);
		const [recount, removal] = [items[1], items[3]];
		for (const item of [recount, removal]) {
			expect(item.querySelector('a')).toBeNull();
			// The page names the format, so the row does not, and a recount has no score.
			expect(item.textContent).not.toContain('Mixed doubles');
			expect(item.textContent).not.toMatch(/\d+-\d+/);
			// Its icon takes the chevron's place: the row draws one icon.
			expect(item.querySelectorAll('svg')).toHaveLength(1);
		}
		const text = (item: Element) => item.textContent?.replace(/\s+/g, ' ').trim();
		expect(text(recount)).toMatch(
			/^Recounted Demonstration 16 Nov 2026 All matches were counted again/
		);
		expect(text(recount)).toContain('Rating after: 3.31 · Reliability: 40 out of 100');
		expect(recount.querySelector('[data-testid="row-icon"]')?.getAttribute('data-kind')).toBe(
			'replay'
		);
		expect(text(removal)).toMatch(
			/^Removed Demonstration 15 Nov 2026 All matches were counted again/
		);
		expect(text(removal)).toContain('this rating no longer applies.');
		expect(text(removal)).toContain('Rating removed: 2.95 · Reliability: 12 out of 100');
		expect(removal.querySelector('[data-testid="row-icon"]')?.getAttribute('data-kind')).toBe(
			'removed'
		);
	});

	it('shows the recorded day and the change, still linked, while a match loads', async () => {
		await shown(() => new Promise<never>(() => {}));
		const newest = rowLinks().first();
		await expect.element(newest).toHaveAttribute('href', `/matches/${NEWEST}`);
		await expect.poll(() => drawn(newest)).toMatch(/After a match, 17 Nov 2026/);
		await expect.poll(() => drawn(newest)).toMatch(/\+0\.04/);
	});

	it('still shows the change and links when a match fails to load or is not there', async () => {
		await shown(async (asked) => {
			if (asked === NEWEST) throw new Error('404');
			return MATCHES[asked];
		});
		await expect
			.element(page.getByRole('link', { name: /^Mixed doubles, played 12 Nov 2026/ }))
			.toBeVisible();
		const newest = rowLinks().first();
		await expect.element(newest).toHaveAttribute('href', `/matches/${NEWEST}`);
		await expect.poll(() => drawn(newest)).toMatch(/After a match, 17 Nov 2026/);
		await expect.poll(() => drawn(newest)).toMatch(/\+0\.04/);
		expect(drawn(newest)).not.toMatch(/Played/);
	});

	it('reads only the matches on the page, and the next page on Older', async () => {
		const asked: string[] = [];
		const { onpage } = await shown(async (match) => {
			asked.push(match);
			return MATCHES[match];
		});
		await expect.poll(() => asked).toEqual([NEWEST, OLDER]);
		await page.getByRole('button', { name: 'Older' }).click();
		expect(onpage).toHaveBeenCalledWith(5);
		await expect
			.element(page.getByRole('link', { name: /^Mixed doubles, played 7 Nov 2026, 11-9\./ }))
			.toBeVisible();
		expect(asked).toEqual([NEWEST, OLDER, OLDEST]);
		await page.getByRole('button', { name: 'Newer' }).click();
		await expect.poll(() => rowLinks().elements()).toHaveLength(3);
	});

	it('takes each link in order by keyboard, each with a name of its own', async () => {
		await shown();
		await expect.element(page.getByRole('link', { name: /Change \+0\.02/ })).toBeVisible();
		const names = rowLinks()
			.elements()
			.map((link) => link.getAttribute('aria-label') ?? link.textContent);
		expect(new Set(names).size).toBe(3);
		(rowLinks().first().element() as HTMLElement).focus();
		await userEvent.tab();
		await expect.element(rowLinks().nth(1)).toHaveFocus();
		await userEvent.tab();
		await expect.element(rowLinks().nth(2)).toHaveFocus();
		await userEvent.tab();
		// Newer is disabled on the first page, so Older is next.
		await expect.element(page.getByRole('button', { name: 'Older' })).toHaveFocus();
	});

	it('shows a focus ring on a row link', async () => {
		await shown();
		await expect.poll(() => rowLinks().elements()).toHaveLength(3);
		// From the top of the page, the keyboard's first stop is the newest row.
		(document.activeElement as HTMLElement | null)?.blur();
		await userEvent.tab();
		await expect.element(rowLinks().first()).toHaveFocus();
		const style = getComputedStyle(rowLinks().first().element());
		expect(style.outlineStyle).toBe('solid');
		expect(style.outlineWidth).toBe('2px');
	});

	it('fits a 320px phone with no sideways scroll', async () => {
		await page.viewport(320, 640);
		const { screen } = await shown();
		await expect.poll(() => rowLinks().elements()).toHaveLength(3);
		// The app's gutter, which the rows' hover background reaches into.
		const root = screen.container as HTMLElement;
		root.style.boxSizing = 'border-box';
		root.style.width = '320px';
		root.style.paddingInline = '1rem';
		expect(root.scrollWidth).toBeLessThanOrEqual(320);
	});
});
