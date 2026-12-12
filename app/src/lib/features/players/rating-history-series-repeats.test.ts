import { expect, it } from 'vitest';
import { buildCode } from '#lib/domain/index.js';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange } from './types.js';

// Made-up changes, one a day, newest first.
const change = (index: number): RatingChange => ({
	format: 'singles',
	kind: 'live_update',
	value: 3 + index / 1000,
	reliability: 50,
	importedReliability: null,
	established: true,
	reliabilityLevel: 'reliable',
	demonstration: true,
	recordedAt: new Date(Date.UTC(2026, 10, 20) - index * 864e5).toISOString(),
	match: null,
	delta: 0.01
});

it('drops a change repeated across two pages, as when one lands between the reads', async () => {
	// A new change landed after the first page was read, so every row moved down by one and the
	// second page starts with the last row of the first.
	const series = new RatingHistorySeries(async (_code, offset) =>
		offset === 0
			? { items: Array.from({ length: 100 }, (_, i) => change(i)), count: 120 }
			: { items: Array.from({ length: 21 }, (_, i) => change(99 + i)), count: 121 }
	);
	await series.load(buildCode('player', '4RWN8TQ'));
	expect(series.items).toHaveLength(120);
	expect(new Set(series.items.map((item) => item.recordedAt)).size).toBe(120);
});

it('keeps two changes that differ, even on the same day', async () => {
	const same = change(0);
	const other = { ...same, value: same.value + 0.01, delta: 0.02 };
	const series = new RatingHistorySeries(async () => ({ items: [same, other], count: 2 }));
	await series.load(buildCode('player', '4RWN8TQ'));
	expect(series.items).toHaveLength(2);
});
