import { afterEach, describe, expect, it, vi } from 'vitest';
import { MatchCache, matchCache } from './cache.svelte.js';
import openJson from '#lib/api/schema/open.json?raw';
import {
	emptyTitle,
	fetcherFor,
	filterFromSearch,
	filterLabel,
	matchesQuery,
	statesFromSearch,
	statesLabel,
	MATCH_FILTERS,
	STATE_FILTERS,
	type MatchFilter,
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

	it('is all matches for anything else, chips included', () => {
		expect(filterFromSearch(search(''))).toBe('all');
		expect(filterFromSearch(search('show='))).toBe('all');
		expect(filterFromSearch(search('show=all'))).toBe('all');
		expect(filterFromSearch(search('show=disputed'))).toBe('all');
		expect(filterFromSearch(search('show=held'))).toBe('all');
		expect(filterFromSearch(search('show=Needs-you'))).toBe('all');
		expect(filterFromSearch(search('show=toString'))).toBe('all');
	});
});

describe('statesFromSearch', () => {
	it('reads each chip', () => {
		for (const { value } of STATE_FILTERS) {
			expect(statesFromSearch(search(`show=${value}`))).toEqual([value]);
		}
	});

	it('turns on one chip for an old Disputed or On hold link', () => {
		expect(statesFromSearch(search('show=disputed'))).toEqual(['disputed']);
		expect(statesFromSearch(search('show=on-hold'))).toEqual(['on-hold']);
		expect(statesFromSearch(search('show=disputed&page=2'))).toEqual(['disputed']);
	});

	it('reads every show, in chip order, each once', () => {
		expect(statesFromSearch(search('show=voided&show=waiting&show=voided'))).toEqual([
			'waiting',
			'voided'
		]);
	});

	it('drops unknown values and has no chips under Needs you', () => {
		expect(statesFromSearch(search('show=held&show=Disputed&show=toString'))).toEqual([]);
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
		expect(matchesQuery('needs-you')).toBe('?show=needs-you');
		expect(matchesQuery('needs-you', 3)).toBe('?show=needs-you&page=3');
		expect(matchesQuery('all', 2, ['on-hold', 'disputed'])).toBe(
			'?show=disputed&show=on-hold&page=2'
		);
	});

	it('gives Needs you no chips', () => {
		expect(matchesQuery('needs-you', 1, ['disputed'])).toBe('?show=needs-you');
	});

	it('reads back as the same list and chips', () => {
		const cases: [MatchFilter, StateFilter[]][] = [
			['all', []],
			['all', ['disputed']],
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

describe('filters against the schema', () => {
	// A new state in the backend's show filter fails this until it gets a chip.
	it('has Needs you and a chip for every other MyMatchState, and only those', () => {
		const doc = JSON.parse(openJson) as {
			components: { schemas: Record<string, { enum?: string[] }> };
		};
		const states = doc.components.schemas.MyMatchState.enum ?? [];
		expect(states.length).toBeGreaterThan(0);
		expect(['needs-you', ...STATE_FILTERS.map(({ value }) => value)]).toEqual(states);
	});
});

describe('emptyTitle', () => {
	it('names Needs you and each single chip', () => {
		expect([
			emptyTitle('needs-you'),
			...STATE_FILTERS.map(({ value }) => emptyTitle([value]))
		]).toEqual([
			'Nothing to confirm or vouch for',
			'No matches waiting on the other team',
			'No disputed matches',
			'No matches on hold',
			'No confirmed matches',
			'No voided matches'
		]);
	});

	it('says it once for several chips', () => {
		expect(emptyTitle(['disputed', 'on-hold'])).toBe('No matches with these statuses');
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

	it.each(STATE_FILTERS.map(({ value }) => value))(
		'reads the backend list of one state for the %s chip',
		async (state) => {
			mocked.listMyMatches.mockResolvedValue({ items: [match], count: 3 });
			expect(await fetcherFor('all', () => [state])(TAMSIN, 20, options)).toEqual({
				items: [match],
				count: 3
			});
			expect(mocked.listMyMatches).toHaveBeenCalledWith([state], 20, options);
			expect(mocked.listMatches).not.toHaveBeenCalled();
		}
	);

	it('asks for every chip that is on, read at each fetch', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [match], count: 1 });
		let states: StateFilter[] = ['disputed'];
		const fetch = fetcherFor('all', () => states);
		await fetch(TAMSIN, 0, options);
		expect(mocked.listMyMatches).toHaveBeenLastCalledWith(['disputed'], 0, options);
		states = ['disputed', 'on-hold'];
		await fetch(TAMSIN, 20, options);
		expect(mocked.listMyMatches).toHaveBeenLastCalledWith(['disputed', 'on-hold'], 20, options);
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
