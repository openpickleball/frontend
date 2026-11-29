import { afterEach, describe, expect, it, vi } from 'vitest';
import { MatchCache, matchCache } from './cache.svelte.js';
import openJson from '#lib/api/schema/open.json?raw';
import {
	emptyTitle,
	fetcherFor,
	filterFromSearch,
	filterLabel,
	matchesQuery,
	MATCH_FILTERS,
	type MatchFilter
} from './filter.js';
import { needsYou } from './needs-you.svelte.js';
import * as services from './services.js';
import { TAMSIN, sampleMatch, viewerMatch } from './testing.js';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./services.js')>()),
	listMatches: vi.fn(),
	listMyMatches: vi.fn(),
	listAwaitingConfirmation: vi.fn(),
	listMyHolds: vi.fn()
}));
const mocked = vi.mocked(services);

afterEach(() => vi.resetAllMocks());

const search = (query: string) => new URLSearchParams(query);

describe('filterFromSearch', () => {
	it('reads each filter', () => {
		expect(filterFromSearch(search('show=needs-you'))).toBe('needs-you');
		expect(filterFromSearch(search('show=all'))).toBe('all');
		for (const state of ['waiting', 'disputed', 'on-hold', 'confirmed', 'voided']) {
			expect(filterFromSearch(search(`show=${state}`))).toBe(state);
		}
	});

	it('opens the old Disputed and On hold links on their own pills', () => {
		expect(filterFromSearch(search('show=disputed'))).toBe('disputed');
		expect(filterFromSearch(search('show=on-hold'))).toBe('on-hold');
		expect(filterFromSearch(search('show=disputed&page=2'))).toBe('disputed');
	});

	it('falls back to all when show is missing or unknown', () => {
		expect(filterFromSearch(search(''))).toBe('all');
		expect(filterFromSearch(search('show='))).toBe('all');
		expect(filterFromSearch(search('show=held'))).toBe('all');
		expect(filterFromSearch(search('show=Disputed'))).toBe('all');
		expect(filterFromSearch(search('show=toString'))).toBe('all');
	});
});

describe('matchesQuery', () => {
	it('leaves the defaults out', () => {
		expect(matchesQuery('all')).toBe('');
		expect(matchesQuery('all', 1)).toBe('');
	});

	it('keeps the filter and the page', () => {
		expect(matchesQuery('all', 2)).toBe('?page=2');
		expect(matchesQuery('needs-you')).toBe('?show=needs-you');
		expect(matchesQuery('needs-you', 3)).toBe('?show=needs-you&page=3');
	});

	it('reads back as the same filter', () => {
		for (const { value } of MATCH_FILTERS) {
			expect(filterFromSearch(search(matchesQuery(value, 2).slice(1)))).toBe(value);
		}
	});
});

describe('filterLabel', () => {
	it('names the filters in the order of the pills', () => {
		expect(MATCH_FILTERS.map(({ value }) => filterLabel(value))).toEqual([
			'All',
			'Needs you',
			'Waiting',
			'Disputed',
			'On hold',
			'Confirmed',
			'Voided'
		]);
	});
});

describe('MATCH_FILTERS against the schema', () => {
	// A new state in the backend's show filter fails this until it gets a pill.
	it('has a pill for every MyMatchState, and only those besides All', () => {
		const doc = JSON.parse(openJson) as {
			components: { schemas: Record<string, { enum?: string[] }> };
		};
		const states = doc.components.schemas.MyMatchState.enum ?? [];
		expect(states.length).toBeGreaterThan(0);
		expect(MATCH_FILTERS.map(({ value }) => value).filter((value) => value !== 'all')).toEqual(
			states
		);
	});
});

describe('emptyTitle', () => {
	it('names the pill when it has no matches', () => {
		expect(
			MATCH_FILTERS.flatMap(({ value }) => (value === 'all' ? [] : [emptyTitle(value)]))
		).toEqual([
			'Nothing to confirm or vouch for',
			'No matches waiting on the other team',
			'No disputed matches',
			'No matches on hold',
			'No confirmed matches',
			'No voided matches'
		]);
	});
});

describe('fetcherFor', () => {
	const cache = new MatchCache(() => TAMSIN);
	const options = { limit: 20, cache };
	const match = sampleMatch();

	it('reads the history for all', async () => {
		mocked.listMatches.mockResolvedValue({ items: [match], count: 26 });
		expect(await fetcherFor('all')(TAMSIN, 20, options)).toEqual({ items: [match], count: 26 });
		expect(mocked.listMatches).toHaveBeenCalledWith(TAMSIN, 20, options);
	});

	it.each(['waiting', 'disputed', 'on-hold', 'confirmed', 'voided'] as const)(
		'reads the backend list of one state for %s',
		async (state: MatchFilter) => {
			mocked.listMyMatches.mockResolvedValue({ items: [match], count: 3 });
			expect(await fetcherFor(state)(TAMSIN, 20, options)).toEqual({ items: [match], count: 3 });
			expect(mocked.listMyMatches).toHaveBeenCalledWith([state], 20, options);
			expect(mocked.listMatches).not.toHaveBeenCalled();
		}
	);

	it('pages through the app-wide Needs you list for needs-you', async () => {
		matchCache.reset();
		needsYou.reset();
		matchCache.setOwnerSource(() => TAMSIN);
		const older = viewerMatch({}, { playedOn: '2026-11-01' });
		mocked.listAwaitingConfirmation.mockImplementation(async (_offset, { cache } = {}) => {
			cache?.rememberAll([older]);
			return { items: [older], count: 1 };
		});
		mocked.listMyHolds.mockResolvedValue({ items: [], count: 0 });
		expect(await fetcherFor('needs-you')(TAMSIN, 0, options)).toEqual({
			items: [older],
			count: 1
		});
		expect(await fetcherFor('needs-you')(TAMSIN, 20, options)).toEqual({ items: [], count: 1 });
		// The app-wide cache, not the one passed in, so the count is the nav badge's count.
		expect(mocked.listAwaitingConfirmation).toHaveBeenCalledWith(0, {
			limit: 100,
			cache: matchCache
		});
		matchCache.reset();
	});

	it('throws the Needs you failure, so the page can say it', async () => {
		needsYou.reset();
		const down = new Error('down');
		mocked.listAwaitingConfirmation.mockRejectedValue(down);
		mocked.listMyHolds.mockResolvedValue({ items: [], count: 0 });
		await expect(fetcherFor('needs-you')(TAMSIN, 0, options)).rejects.toBe(down);
	});
});
