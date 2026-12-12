import { expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { buildCode } from '#lib/domain/index.js';
import { RatingHistorySeries } from './rating-history-series.svelte.js';
import { fetchRatingHistory } from './services.js';

// A made-up history of 150 rows. The first page of 100 holds only rows in a format the app does
// not know yet, which the app leaves out. The second page is a known format.
const row = (format: string, index: number) => ({
	rating_format: format,
	kind: 'live_update',
	rating: 3 + index / 1000,
	reliability: 50,
	imported_reliability: null,
	reliabilityLevel: 'reliable',
	established: true,
	spec_version: '1.0.0rc1',
	demonstration: true,
	recorded_at: new Date(Date.UTC(2026, 10, 20) - index * 864e5).toISOString(),
	match: null,
	delta: 0.01
});

it('keeps reading past a page whose rows the app does not know', async () => {
	const api = createApi({
		baseUrl: 'http://localhost',
		fetch: async (input: RequestInfo | URL) => {
			const url = new URL(input instanceof Request ? input.url : String(input));
			const offset = Number(url.searchParams.get('offset'));
			const limit = Number(url.searchParams.get('limit'));
			const items = Array.from({ length: Math.max(0, Math.min(limit, 150 - offset)) }, (_, i) =>
				row(offset + i < 100 ? 'quads' : 'singles', offset + i)
			);
			return new Response(JSON.stringify({ items, count: 150 }), {
				headers: { 'Content-Type': 'application/json' }
			});
		}
	});
	const series = new RatingHistorySeries((code, offset, limit) =>
		fetchRatingHistory(code, offset, { api, limit })
	);
	await series.load(buildCode('player', '4RWN8TQ'));
	expect(series.status).toBe('ready');
	expect(series.items).toHaveLength(50);
	expect(series.truncated).toBe(false);
});
