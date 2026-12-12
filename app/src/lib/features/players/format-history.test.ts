import { describe, expect, it } from 'vitest';
import { AppError } from '#lib/api/index.js';
import { buildCode } from '#lib/domain/index.js';
import { FormatHistory } from './format-history.svelte.js';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import type { RatingChange, RatingFormat } from './types.js';

const CODE = buildCode('player', '4RWN8TQ');

/** A made-up change on day `day` of November 2026. */
function change(format: RatingFormat, day: number): RatingChange {
	return {
		format,
		kind: 'live_update',
		value: 3 + day / 100,
		reliability: 50,
		importedReliability: null,
		established: true,
		reliabilityLevel: 'reliable',
		demonstration: true,
		recordedAt: new Date(Date.UTC(2026, 10, day, 9)).toISOString(),
		match: null,
		delta: 0.01
	};
}

// Newest first, as the backend sends it: seven singles changes between three doubles ones.
const CHANGES = [20, 19, 18, 17, 16, 15, 14, 13, 12, 11].map((day, i) =>
	change(i % 3 === 0 ? 'doubles' : 'singles', day)
);

async function history(format: () => RatingFormat, changes = CHANGES) {
	const series = new RatingHistorySeries(async (_code, offset, limit) => ({
		items: changes.slice(offset, offset + limit),
		count: changes.length
	}));
	await series.load(CODE);
	return new FormatHistory(series, format);
}

const days = (items: readonly RatingChange[]) =>
	items.map((item) => new Date(item.recordedAt).getUTCDate());

describe('FormatHistory (frontend#408)', () => {
	it("keeps one format's changes, newest first as sent, 5 a page", async () => {
		const shown = await history(() => 'singles');
		expect(shown.status).toBe('ready');
		expect(shown.count).toBe(6);
		expect(days(shown.items)).toEqual([19, 18, 16, 15, 13]);
		shown.show(5);
		expect(shown.offset).toBe(5);
		expect(days(shown.items)).toEqual([12]);
	});

	it('starts a new format on its first page', async () => {
		let format: RatingFormat = 'singles';
		const shown = await history(() => format);
		shown.show(5);
		format = 'doubles';
		expect(shown.offset).toBe(0);
		expect(days(shown.items)).toEqual([20, 17, 14, 11]);
	});

	it('has no change in a format with none', async () => {
		const shown = await history(() => 'mixed_doubles');
		expect(shown.count).toBe(0);
		expect(shown.items).toEqual([]);
	});

	it('takes the status and failure from the whole history, and loads it again on retry', async () => {
		let reads = 0;
		const series = new RatingHistorySeries(async () => {
			reads++;
			if (reads === 1) {
				throw new AppError({ kind: 'network', status: 0, code: 'x', message: 'x', fields: {} });
			}
			return { items: CHANGES, count: CHANGES.length };
		});
		await series.load(CODE);
		const shown = new FormatHistory(series, () => 'doubles');
		expect(shown.status).toBe('error');
		expect(shown.errorKind).toBe('network');
		await shown.retry();
		expect(shown.status).toBe('ready');
		expect(shown.count).toBe(4);
	});
});
