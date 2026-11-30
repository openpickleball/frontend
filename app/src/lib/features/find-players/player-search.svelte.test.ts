import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { parsePlayerCode, type PlayerCode } from '#lib/domain/index.js';
import { PlayerSearch, SEARCH_DELAY, type SearchMessages } from './player-search.svelte.js';
import { looksLikeCode, type SearchOptions, type SearchResult } from './search.js';

function code(raw: string): PlayerCode {
	const parsed = parsePlayerCode(raw);
	if (!parsed.ok) throw new Error('bad code');
	return parsed.value;
}
const BEA = code(PLAYERS.find((p) => p.key === 'bea')!.code);
const KIT = code(PLAYERS.find((p) => p.key === 'kit')!.code);

const PARTIAL = 'Enter the whole OPEN code.';
const NOT_FOUND = 'No player has that OPEN code.';

/** A code lookup whose answers the test releases by hand, in any order. */
function manualLookup() {
	const calls: { code: PlayerCode; signal: AbortSignal; resolve: (r: SearchResult) => void }[] = [];
	const lookup = (c: PlayerCode, options?: SearchOptions) =>
		new Promise<SearchResult>((resolve) => {
			calls.push({ code: c, signal: options!.signal!, resolve });
		});
	return { lookup, calls };
}

function withCode(lookup: (c: PlayerCode, options?: SearchOptions) => Promise<SearchResult>) {
	return { looksLike: looksLikeCode, lookup, partial: PARTIAL, notFound: NOT_FOUND };
}

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe('PlayerSearch messages', () => {
	const messages: SearchMessages = {
		empty: 'Empty.',
		throttled: 'Slow down. Try again',
		signedOut: 'Signed out.',
		offline: 'Offline.',
		invalid: 'Invalid.',
		generic: 'Generic.'
	};

	it('uses the wording it is given', async () => {
		const cases: [SearchResult, string][] = [
			[{ ok: true, items: [] }, 'Empty.'],
			[{ ok: false, kind: 'throttled', retryAfter: 20 }, 'Slow down. Try again in 20 seconds.'],
			[{ ok: false, kind: 'signed-out', retryAfter: null }, 'Signed out.'],
			[{ ok: false, kind: 'offline', retryAfter: null }, 'Offline.'],
			[{ ok: false, kind: 'invalid', retryAfter: null }, 'Invalid.'],
			[{ ok: false, kind: 'other', retryAfter: null }, 'Generic.']
		];
		for (const [result, message] of cases) {
			const finder = new PlayerSearch({ search: async () => result, messages });
			finder.query('bea');
			await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
			expect(finder.message).toBe(message);
		}
	});

	it("uses the Players page's wording by default", async () => {
		const finder = new PlayerSearch({ search: async () => ({ ok: true, items: [] }) });
		finder.query('zzz');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(finder.message).toBe('No players found. Check the spelling, or search by OPEN code.');
	});

	it('waits 300ms by default', async () => {
		const search = vi.fn(async () => ({ ok: true, items: [] }) as SearchResult);
		const finder = new PlayerSearch({ search });
		finder.query('bea');
		await vi.advanceTimersByTimeAsync(299);
		expect(search).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(1);
		expect(search).toHaveBeenCalledTimes(1);
	});
});

describe('PlayerSearch code lookup', () => {
	it('looks up a whole code instead of searching it as a name', async () => {
		const search = vi.fn(async () => ({ ok: true, items: [] }) as SearchResult);
		const lookup = vi
			.fn<(c: PlayerCode) => Promise<SearchResult>>()
			.mockResolvedValue({ ok: true, items: [{ code: BEA, name: 'Bea' }] });
		const finder = new PlayerSearch({ search, code: withCode(lookup) });
		finder.query(` ${BEA.toLowerCase()} `);
		expect(lookup).not.toHaveBeenCalled();
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(search).not.toHaveBeenCalled();
		expect(lookup).toHaveBeenCalledTimes(1);
		expect(lookup.mock.calls[0][0]).toBe(BEA);
		expect(finder.status).toBe('results');
		expect(finder.items).toEqual([{ code: BEA, name: 'Bea' }]);
	});

	it('says so when no player has the code', async () => {
		const finder = new PlayerSearch({
			code: withCode(async () => ({ ok: true, items: [] }))
		});
		finder.query(BEA);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(finder.status).toBe('empty');
		expect(finder.message).toBe(NOT_FOUND);
	});

	it('gives a hint for part of a code, and sends nothing', async () => {
		const search = vi.fn(async () => ({ ok: true, items: [] }) as SearchResult);
		const lookup = vi.fn(async () => ({ ok: true, items: [] }) as SearchResult);
		const finder = new PlayerSearch({ search, code: withCode(lookup) });
		finder.query('P-7K3M');
		expect(finder.status).toBe('hint');
		expect(finder.message).toBe(PARTIAL);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY * 2);
		expect(search).not.toHaveBeenCalled();
		expect(lookup).not.toHaveBeenCalled();
		expect(finder.status).toBe('hint');
	});

	it('drops a code answer that comes after newer text', async () => {
		const { lookup, calls } = manualLookup();
		const finder = new PlayerSearch({ code: withCode(lookup) });
		finder.query(BEA);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		finder.query(KIT);
		expect(calls[0].signal.aborted).toBe(true);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		calls[1].resolve({ ok: true, items: [{ code: KIT, name: 'Kit' }] });
		await vi.advanceTimersByTimeAsync(0);
		calls[0].resolve({ ok: true, items: [{ code: BEA, name: 'Bea' }] });
		await vi.advanceTimersByTimeAsync(0);
		expect(finder.items).toEqual([{ code: KIT, name: 'Kit' }]);
	});

	it('waits out a 429 on a code lookup too', async () => {
		const lookup = vi
			.fn<(c: PlayerCode) => Promise<SearchResult>>()
			.mockResolvedValueOnce({ ok: false, kind: 'throttled', retryAfter: 10 })
			.mockResolvedValue({ ok: true, items: [{ code: BEA, name: 'Bea' }] });
		const finder = new PlayerSearch({ code: withCode(lookup) });
		finder.query(BEA);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(finder.status).toBe('throttled');
		expect(finder.message).toBe('Too many searches. Try again in 10 seconds.');
		await vi.advanceTimersByTimeAsync(10_000 + SEARCH_DELAY);
		expect(lookup).toHaveBeenCalledTimes(2);
		expect(finder.status).toBe('results');
	});

	it('still searches names that are not codes', async () => {
		const search = vi.fn(async (): Promise<SearchResult> => ({
			ok: true,
			items: [{ code: KIT, name: 'Kit' }]
		}));
		const lookup = vi.fn(async () => ({ ok: true, items: [] }) as SearchResult);
		const finder = new PlayerSearch({ search, code: withCode(lookup) });
		finder.query('Kit Ash');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(search).toHaveBeenCalledTimes(1);
		expect(lookup).not.toHaveBeenCalled();
		expect(finder.status).toBe('results');
	});

	it('stays quiet for text too short to search, even when it starts like a code', async () => {
		const finder = new PlayerSearch({ code: withCode(async () => ({ ok: true, items: [] })) });
		finder.query('P-');
		expect(finder.status).toBe('idle');
	});
});
