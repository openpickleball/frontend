// Review finding: on the Players page an old message stayed up while new text waited for its
// search: after the hint, a finished whole code still said "Enter the whole OPEN code" for the
// wait, and an old "No players found" or error stayed up the same way.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { PlayerSearch, SEARCH_DELAY } from './player-search.svelte.js';
import { looksLikeCode, type SearchResult } from './search.js';

const KIT = PLAYERS.find((p) => p.key === 'kit')!.code;

function setup(answer: SearchResult) {
	return new PlayerSearch({
		search: async () => answer,
		code: {
			looksLike: looksLikeCode,
			lookup: async () => ({ ok: true, items: [] }),
			partial: 'Enter the whole OPEN code.',
			notFound: 'No player has that OPEN code.'
		}
	});
}

beforeEach(() => {
	vi.useFakeTimers();
});
afterEach(() => {
	vi.useRealTimers();
});

describe('PlayerSearch on the Players page, while new text waits', () => {
	it('drops the hint at once when the code is finished', () => {
		const finder = setup({ ok: true, items: [] });
		finder.query(KIT.slice(0, -1));
		expect(finder.status).toBe('hint');
		finder.query(KIT);
		expect(finder.status).toBe('loading');
		expect(finder.message).toBe('');
	});

	it('drops an old "No players found" at once for new text', async () => {
		const finder = setup({ ok: true, items: [] });
		finder.query('zzqx');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(finder.status).toBe('empty');
		finder.query('zzqxy');
		expect(finder.status).toBe('loading');
		expect(finder.message).toBe('');
	});

	it('drops an old error at once for new text', async () => {
		const finder = setup({ ok: false, kind: 'offline', retryAfter: null });
		finder.query('bea');
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(finder.status).toBe('error');
		finder.query('bea m');
		expect(finder.status).toBe('loading');
		expect(finder.message).toBe('');
	});
});
