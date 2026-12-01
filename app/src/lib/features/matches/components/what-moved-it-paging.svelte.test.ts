import { expect, it } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import {
	FormatHistory,
	RatingHistorySeries,
	type RatingChange
} from '#lib/features/players/index.js';
import { MovedMatches } from '../moved-matches.svelte.js';
import { TAMSIN, sampleMatch } from '../testing.js';
import WhatMovedIt from './what-moved-it.svelte';

const NEWEST = buildCode('match', '7QK2H9WD3NF') as MatchCode;
const OLDEST = buildCode('match', 'X4NC2GHJ9VQ') as MatchCode;

const change = (match: MatchCode, day: number): RatingChange => ({
	format: 'mixed_doubles',
	kind: 'live_update',
	value: 3.42,
	reliability: 65,
	importedReliability: null,
	established: true,
	provisional: false,
	demonstration: true,
	recordedAt: `2026-11-${day}T09:00:00Z`,
	match,
	delta: 0.04
});

// Made up: five changes from one match on the first page, one from another on the second. Each
// has its own day, since the history keeps a repeated change once.
const CHANGES = [
	...Array.from({ length: 5 }, (_, i) => change(NEWEST, 20 - i)),
	change(OLDEST, 10)
];

const drawn = (link: Element) =>
	link.querySelector('[aria-hidden="true"]')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

it('reads no match again and keeps each row as it was on Older then Newer', async () => {
	const series = new RatingHistorySeries(async (_code, offset, limit) => ({
		items: CHANGES.slice(offset, offset + limit),
		count: CHANGES.length
	}));
	await series.load(TAMSIN);
	const history = new FormatHistory(series, () => 'mixed_doubles');
	const asked: string[] = [];
	const reads = new MovedMatches(async (code) => {
		asked.push(code);
		return sampleMatch({ code: code as Match['code'], viewerSide: 'a', playedOn: '2026-11-14' });
	});
	const onpage = (offset: number) => history.show(offset);
	await render(WhatMovedIt, { history, onpage, reads });
	const links = () => page.getByTestId('rating-history').getByRole('link');
	await expect.poll(() => drawn(links().first().element())).toMatch(/Played 14 Nov 2026/);

	await page.getByRole('button', { name: 'Older' }).click();
	await expect.poll(() => links().elements()).toHaveLength(1);
	await page.getByRole('button', { name: 'Newer' }).click();
	await expect.poll(() => links().elements()).toHaveLength(5);
	// Every row shows the match at once: none falls back to the recorded day while it reads again.
	expect(
		links()
			.elements()
			.map(drawn)
			.every((text) => /Played 14 Nov 2026/.test(text))
	).toBe(true);
	expect(asked).toEqual([NEWEST, OLDEST]);
});
