import { afterEach, describe, expect, it, vi } from 'vitest';
import { MatchCache, matchCache } from './cache.svelte.js';
import {
	fetcherFor,
	filterFromSearch,
	filterLabel,
	matchesQuery,
	statesFromSearch,
	statesLabel,
	MATCH_FILTERS,
	STATE_FILTERS,
	type StateFilter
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
	it('reads Needs you, from any show', () => {
		expect(filterFromSearch(search('show=needs-you'))).toBe('needs-you');
		expect(filterFromSearch(search('show=disputed&show=needs-you'))).toBe('needs-you');
	});

	it('is all matches for anything else', () => {
		expect(filterFromSearch(search(''))).toBe('all');
		expect(filterFromSearch(search('show=all'))).toBe('all');
		expect(filterFromSearch(search('show=disputed'))).toBe('all');
		expect(filterFromSearch(search('show=Needs-you'))).toBe('all');
		expect(filterFromSearch(search('show=toString'))).toBe('all');
	});
});

describe('statesFromSearch', () => {
	it('turns on one chip for an old Disputed or On hold link', () => {
		expect(statesFromSearch(search('show=disputed'))).toEqual(['disputed']);
		expect(statesFromSearch(search('show=on-hold&page=2'))).toEqual(['on-hold']);
	});

	it('reads every show, in chip order, each once', () => {
		expect(statesFromSearch(search('show=voided&show=waiting&show=voided'))).toEqual([
			'waiting',
			'voided'
		]);
	});

	it('drops unknown values and has no chips under Needs you', () => {
		expect(statesFromSearch(search('show=later&show=Disputed&show=toString'))).toEqual([]);
		expect(statesFromSearch(search('show=all'))).toEqual([]);
		expect(statesFromSearch(search('show=needs-you&show=disputed'))).toEqual([]);
	});
});

describe('matchesQuery', () => {
	it('leaves the defaults out', () => {
		expect(matchesQuery('all')).toBe('');
		expect(matchesQuery('all', 1, [])).toBe('');
	});

	it('keeps the list, the chips and the page', () => {
		expect(matchesQuery('all', 2)).toBe('?page=2');
		expect(matchesQuery('needs-you', 3)).toBe('?show=needs-you&page=3');
		expect(matchesQuery('all', 2, ['on-hold', 'disputed'])).toBe(
			'?show=disputed&show=on-hold&page=2'
		);
	});

	it('gives Needs you no chips', () => {
		expect(matchesQuery('needs-you', 1, ['disputed'])).toBe('?show=needs-you');
	});

	it('reads back as the same list and chips', () => {
		const cases: [(typeof MATCH_FILTERS)[number]['value'], StateFilter[]][] = [
			['all', []],
			['all', ['waiting', 'voided']],
			['needs-you', []]
		];
		for (const [filter, states] of cases) {
			const back = search(matchesQuery(filter, 2, states).slice(1));
			expect(filterFromSearch(back)).toBe(filter);
			expect(statesFromSearch(back)).toEqual(states);
		}
	});
});

describe('labels', () => {
	it('names the two lists and the five chips, in order', () => {
		expect(MATCH_FILTERS.map(({ value }) => filterLabel(value))).toEqual([
			'All matches',
			'Needs you'
		]);
		expect(STATE_FILTERS.map(({ label }) => label)).toEqual([
			'Waiting',
			'Disputed',
			'On hold',
			'Confirmed',
			'Voided'
		]);
	});

	it('joins the chips that are on with "or", in chip order', () => {
		expect(statesLabel([])).toBe('');
		expect(statesLabel(['disputed'])).toBe('Disputed');
		expect(statesLabel(['on-hold', 'disputed'])).toBe('Disputed or On hold');
		expect(statesLabel(['voided', 'waiting', 'disputed'])).toBe('Waiting, Disputed or Voided');
	});
});

describe('fetcherFor', () => {
	const cache = new MatchCache(() => TAMSIN);
	const options = { limit: 20, cache };
	const match = sampleMatch();

	it('reads the history for all matches with no chip on', async () => {
		mocked.listMatches.mockResolvedValue({ items: [match], count: 26 });
		expect(await fetcherFor('all')(TAMSIN, 20, options)).toEqual({ items: [match], count: 26 });
		expect(mocked.listMatches).toHaveBeenCalledWith(TAMSIN, 20, options);
		expect(mocked.listMyMatches).not.toHaveBeenCalled();
	});

	it('asks the backend for the chips that are on, read at each fetch', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [match], count: 1 });
		let states: StateFilter[] = ['disputed'];
		const fetch = fetcherFor('all', () => states);
		await fetch(TAMSIN, 0, options);
		expect(mocked.listMyMatches).toHaveBeenLastCalledWith(['disputed'], 0, options);
		states = ['disputed', 'on-hold'];
		await fetch(TAMSIN, 20, options);
		expect(mocked.listMyMatches).toHaveBeenLastCalledWith(['disputed', 'on-hold'], 20, options);
		expect(mocked.listMatches).not.toHaveBeenCalled();
	});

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
		// Not the backend's show=needs-you (frontend#387).
		expect(mocked.listMyMatches).not.toHaveBeenCalled();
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
