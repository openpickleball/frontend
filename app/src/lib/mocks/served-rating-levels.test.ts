import { describe, expect, it } from 'vitest';
import { PLAYERS, RANKING_PLAYERS } from './fixtures';
import { createMockStore } from './store';

// Every rating the mock serves carries `official` and `reliability_level` as the backend sets
// them (backend 46164794): official only for singles and doubles, and the level from the
// stored reliability and established flag (apps/ratings/reliability.py).

const OFFICIAL = new Set(['singles', 'doubles']);

function level(reliability: number, established: boolean): string {
	if (reliability >= 60 && established) return 'reliable';
	if (reliability >= 30) return 'building';
	return 'new';
}

type Served = {
	official?: unknown;
	reliability_level?: unknown;
	reliability: number;
	established: boolean;
};

function check(format: string, rating: Served, where: string) {
	expect(rating.official, where).toBe(OFFICIAL.has(format));
	expect(rating.reliability_level, where).toBe(level(rating.reliability, rating.established));
}

describe('served ratings', () => {
	const everyone = [...PLAYERS, ...RANKING_PLAYERS];

	it('carry official and reliability_level on current ratings', () => {
		const store = createMockStore();
		let seen = 0;
		for (const player of everyone) {
			const ratings = store.ratingsFor(player.code, player.accountEmail)?.ratings ?? {};
			for (const [format, rating] of Object.entries(ratings)) {
				check(format, rating as Served, `${player.code} ${format}`);
				seen += 1;
			}
		}
		expect(seen).toBeGreaterThan(0);
	});

	it('carry official and reliability_level on rating history items', () => {
		const store = createMockStore();
		let seen = 0;
		for (const player of everyone) {
			const page = store.ratingHistoryFor(player.code, player.accountEmail, 1000, 0);
			for (const item of page?.items ?? []) {
				check(item.rating_format, item as Served, `${player.code} ${item.recorded_at}`);
				seen += 1;
			}
		}
		expect(seen).toBeGreaterThan(0);
	});
});
