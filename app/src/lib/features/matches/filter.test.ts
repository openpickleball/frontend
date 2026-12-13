import { afterEach, describe, expect, it, vi } from 'vitest';
import { MatchCache, matchCache } from './cache.svelte.js';
import openJson from '#lib/api/schema/open.json?raw';
import {
	emptyTitle,
	fetcherFor,
	formatFromSearch,
	formatLabel,
	listsEveryMatch,
	matchesQuery,
	statesFromSearch,
	statesLabel,
	STATE_FILTERS,
	type StateFilter
} from './filter.js';
import { needsYou } from './needs-you.svelte.js';
import * as services from './services.js';
import { TAMSIN, sampleMatch, viewerMatch } from './testing.js';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./services.js')>()),
	listMyMatches: vi.fn()
}));
const mocked = vi.mocked(services);

afterEach(() => vi.resetAllMocks());

const search = (query: string) => new URLSearchParams(query);

describe('statesFromSearch', () => {
	it('reads each pill', () => {
		for (const { value } of STATE_FILTERS) {
			expect(statesFromSearch(search(`show=${value}`))).toEqual([value]);
		}
	});

	it('turns on one pill for an old Needs you, Disputed or On hold link', () => {
		expect(statesFromSearch(search('show=needs-you'))).toEqual(['needs-you']);
		expect(statesFromSearch(search('show=disputed'))).toEqual(['disputed']);
		expect(statesFromSearch(search('show=on-hold'))).toEqual(['on-hold']);
		expect(statesFromSearch(search('show=disputed&page=2'))).toEqual(['disputed']);
	});

	it('reads every show, in pill order, each once', () => {
		expect(statesFromSearch(search('show=voided&show=waiting&show=voided'))).toEqual([
			'waiting',
			'voided'
		]);
		expect(statesFromSearch(search('show=disputed&show=needs-you'))).toEqual([
			'needs-you',
			'disputed'
		]);
	});

	it('drops unknown values', () => {
		expect(statesFromSearch(search(''))).toEqual([]);
		expect(statesFromSearch(search('show='))).toEqual([]);
		expect(statesFromSearch(search('show=held&show=Disputed&show=toString'))).toEqual([]);
		expect(statesFromSearch(search('show=all'))).toEqual([]);
		expect(statesFromSearch(search('show=Needs-you'))).toEqual([]);
	});
});

describe('listsEveryMatch', () => {
	it('is true with no pill on, or every pill on', () => {
		expect(listsEveryMatch([])).toBe(true);
		expect(listsEveryMatch(STATE_FILTERS.map(({ value }) => value))).toBe(true);
	});

	it('is false for any pills short of all of them', () => {
		expect(listsEveryMatch(['needs-you'])).toBe(false);
		expect(listsEveryMatch(STATE_FILTERS.slice(1).map(({ value }) => value))).toBe(false);
	});
});

describe('matchesQuery', () => {
	it('leaves the defaults out', () => {
		expect(matchesQuery()).toBe('');
		expect(matchesQuery([], 1)).toBe('');
	});

	it('keeps the pills, in pill order, and the page', () => {
		expect(matchesQuery([], 2)).toBe('?page=2');
		expect(matchesQuery(['needs-you'])).toBe('?show=needs-you');
		expect(matchesQuery(['needs-you'], 3)).toBe('?show=needs-you&page=3');
		expect(matchesQuery(['disputed', 'on-hold'], 2)).toBe('?show=on-hold&show=disputed&page=2');
	});

	it('reads back as the same pills', () => {
		const cases: StateFilter[][] = [[], ['disputed'], ['waiting', 'voided'], ['needs-you']];
		for (const states of cases) {
			expect(statesFromSearch(search(matchesQuery(states, 2).slice(1)))).toEqual(states);
		}
	});
});

describe('format pick', () => {
	it('reads ?format=, and takes anything else as All', () => {
		expect(formatFromSearch(search('format=doubles'))).toBe('doubles');
		expect(formatFromSearch(search('format=singles'))).toBe('singles');
		expect(formatFromSearch(search(''))).toBeNull();
		expect(formatFromSearch(search('format=mixed'))).toBeNull();
		expect(formatFromSearch(search('format='))).toBeNull();
	});

	it('names the format for titles, and nothing for All', () => {
		expect(formatLabel('doubles')).toBe('Doubles');
		expect(formatLabel('singles')).toBe('Singles');
		expect(formatLabel(null)).toBe('');
	});

	it('goes first in the address, and is left out for All', () => {
		expect(matchesQuery([], 1, null)).toBe('');
		expect(matchesQuery([], 1, 'doubles')).toBe('?format=doubles');
		expect(matchesQuery(['needs-you'], 2, 'singles')).toBe('?format=singles&show=needs-you&page=2');
		expect(formatFromSearch(search(matchesQuery([], 1, 'singles').slice(1)))).toBe('singles');
	});

	it('names the empty state with the format', () => {
		expect(emptyTitle([], 'doubles')).toBe('No Doubles matches yet');
		expect(emptyTitle(['disputed'], 'singles')).toBe('No Singles matches with this status');
		expect(emptyTitle(['disputed', 'voided'], 'singles')).toBe(
			'No Singles matches with these statuses'
		);
	});
});

describe('labels', () => {
	it('names the six pills, in order', () => {
		expect(STATE_FILTERS.map(({ label }) => label)).toEqual([
			'Needs you',
			'Waiting',
			'On hold',
			'Disputed',
			'Confirmed',
			'Voided'
		]);
	});

	it('joins the pills that are on with "or", in pill order', () => {
		expect(statesLabel([])).toBe('');
		expect(statesLabel(['disputed'])).toBe('Disputed');
		expect(statesLabel(['disputed', 'on-hold'])).toBe('On hold or Disputed');
		expect(statesLabel(['voided', 'waiting', 'needs-you'])).toBe('Needs you, Waiting or Voided');
	});
});

describe('filters against the schema', () => {
	// A new state in the backend's show filter fails this until it gets a pill.
	it('has a pill for every MyMatchState, and only those', () => {
		const doc = JSON.parse(openJson) as {
			components: { schemas: Record<string, { enum?: string[] }> };
		};
		const states = doc.components.schemas.MyMatchState.enum ?? [];
		expect(states.length).toBeGreaterThan(0);
		expect(STATE_FILTERS.map(({ value }) => value).sort()).toEqual([...states].sort());
	});
});

describe('emptyTitle', () => {
	it('names each single pill', () => {
		expect(STATE_FILTERS.map(({ value }) => emptyTitle([value]))).toEqual([
			'Nothing to confirm or vouch for',
			'No matches waiting on the other team',
			'No matches on hold',
			'No disputed matches',
			'No confirmed matches',
			'No voided matches'
		]);
	});

	it('says it once for several pills', () => {
		expect(emptyTitle(['disputed', 'on-hold'])).toBe('No matches with these statuses');
	});
});

describe('fetcherFor', () => {
	const cache = new MatchCache(() => TAMSIN);
	const options = { limit: 20, cache };
	const match = sampleMatch();

	it('reads the history with no pill on', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [match], count: 26 });
		expect(await fetcherFor(() => [])(TAMSIN, 20, options)).toEqual({ items: [match], count: 26 });
		expect(mocked.listMyMatches).toHaveBeenCalledWith([], 20, options);
	});

	it('reads the history with every pill on, since together they are every match', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [match], count: 26 });
		const all = STATE_FILTERS.map(({ value }) => value);
		expect(await fetcherFor(() => all)(TAMSIN, 0, options)).toEqual({ items: [match], count: 26 });
		expect(mocked.listMyMatches).toHaveBeenCalledWith([], 0, options);
	});

	it.each(STATE_FILTERS.map(({ value }) => value).filter((value) => value !== 'needs-you'))(
		'reads the backend list of one state for the %s pill',
		async (state) => {
			mocked.listMyMatches.mockResolvedValue({ items: [match], count: 3 });
			expect(await fetcherFor(() => [state])(TAMSIN, 20, options)).toEqual({
				items: [match],
				count: 3
			});
			expect(mocked.listMyMatches).toHaveBeenCalledWith([state], 20, options);
		}
	);

	it('sends the format with the history and with the pills, read at each fetch', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [match], count: 1 });
		let format: 'doubles' | 'singles' | null = 'doubles';
		const fetch = fetcherFor(
			() => [],
			() => format
		);
		await fetch(TAMSIN, 0, options);
		expect(mocked.listMyMatches).toHaveBeenLastCalledWith([], 0, { ...options, format: 'doubles' });
		format = 'singles';
		const states: StateFilter[] = ['disputed'];
		await fetcherFor(
			() => states,
			() => format
		)(TAMSIN, 20, options);
		expect(mocked.listMyMatches).toHaveBeenLastCalledWith(['disputed'], 20, {
			...options,
			format: 'singles'
		});
	});

	it('reads the backend list for Needs you alone with a format, since the app-wide list has every format', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [match], count: 2 });
		const fetch = fetcherFor(
			() => ['needs-you'],
			() => 'doubles'
		);
		expect(await fetch(TAMSIN, 0, options)).toEqual({ items: [match], count: 2 });
		expect(mocked.listMyMatches).toHaveBeenCalledWith(['needs-you'], 0, {
			...options,
			format: 'doubles'
		});
	});

	it('asks for every pill that is on, read at each fetch', async () => {
		mocked.listMyMatches.mockResolvedValue({ items: [match], count: 1 });
		let states: StateFilter[] = ['disputed'];
		const fetch = fetcherFor(() => states);
		await fetch(TAMSIN, 0, options);
		expect(mocked.listMyMatches).toHaveBeenLastCalledWith(['disputed'], 0, options);
		states = ['disputed', 'on-hold'];
		await fetch(TAMSIN, 20, options);
		expect(mocked.listMyMatches).toHaveBeenLastCalledWith(['disputed', 'on-hold'], 20, options);
		// Needs you with another pill is the backend's list of both.
		states = ['needs-you', 'waiting'];
		await fetch(TAMSIN, 0, options);
		expect(mocked.listMyMatches).toHaveBeenLastCalledWith(['needs-you', 'waiting'], 0, options);
	});

	it('pages through the app-wide Needs you list for the Needs you pill alone', async () => {
		matchCache.reset();
		needsYou.reset();
		matchCache.setOwnerSource(() => TAMSIN);
		const older = viewerMatch({}, { playedOn: '2026-11-01' });
		mocked.listMyMatches.mockImplementation(async (_states, _offset, { cache } = {}) => {
			cache?.rememberAll([older]);
			return { items: [older], count: 1 };
		});
		expect(await fetcherFor(() => ['needs-you'])(TAMSIN, 0, options)).toEqual({
			items: [older],
			count: 1
		});
		expect(await fetcherFor(() => ['needs-you'])(TAMSIN, 20, options)).toEqual({
			items: [],
			count: 1
		});
		// The backend's show=needs-you, read in full on the app-wide cache, not the one passed in,
		// so the count is the bell's badge count.
		expect(mocked.listMyMatches).toHaveBeenCalledWith(['needs-you'], 0, {
			limit: 100,
			cache: matchCache
		});
		matchCache.reset();
	});

	it('throws the Needs you failure, so the page can say it', async () => {
		needsYou.reset();
		const down = new Error('down');
		mocked.listMyMatches.mockRejectedValue(down);
		await expect(fetcherFor(() => ['needs-you'])(TAMSIN, 0, options)).rejects.toBe(down);
	});
});
