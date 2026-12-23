/**
 * `PlayerSearch.nameNotFound` (frontend#899): true only while the last answer is a name search that
 * found nobody. The invite shows on it, so no failure and no OPEN Code may set it.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PLAYERS } from '#lib/mocks/fixtures.js';
import { PlayerSearch, SEARCH_DELAY } from './player-search.svelte.js';
import { looksLikeCode, type SearchFn, type SearchResult } from './search.js';

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

const KIT = PLAYERS.find((p) => p.key === 'kit')!;
const NOBODY: SearchResult = { ok: true, items: [] };
const FOUND: SearchResult = {
	ok: true,
	items: [{ code: KIT.code as never, name: KIT.displayName }]
};

/** The Players page's search, or with `slot` the record form's, which looks up no code. */
function setup(answer: SearchFn, slot = false) {
	const code = {
		looksLike: looksLikeCode,
		lookup: async () => NOBODY,
		partial: 'Enter the whole OPEN Code.',
		notFound: 'No player has that OPEN Code.'
	};
	return new PlayerSearch({ search: answer, ...(slot ? { skip: looksLikeCode } : { code }) });
}

async function ask(finder: PlayerSearch, text: string) {
	finder.query(text);
	await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
}

describe('nameNotFound', () => {
	it('is true once a name search finds nobody, and not before', async () => {
		const finder = setup(async () => NOBODY);
		expect(finder.nameNotFound).toBe(false);
		finder.query('zzqx');
		expect(finder.nameNotFound).toBe(false);
		await vi.advanceTimersByTimeAsync(SEARCH_DELAY);
		expect(finder.status).toBe('empty');
		expect(finder.nameNotFound).toBe(true);
	});

	it('is false when players are found', async () => {
		const finder = setup(async () => FOUND);
		await ask(finder, 'kit');
		expect(finder.status).toBe('results');
		expect(finder.nameNotFound).toBe(false);
	});

	it.each(['throttled', 'signed-out', 'offline', 'held', 'invalid', 'other'] as const)(
		'is false when the search ends as %s, after an earlier one found nobody',
		async (kind) => {
			const answers: SearchResult[] = [NOBODY, { ok: false, kind, retryAfter: null }];
			const finder = setup(async () => answers.shift()!, true);
			await ask(finder, 'zzqx');
			expect(finder.nameNotFound).toBe(true);
			await ask(finder, 'zzqxy');
			expect(finder.nameNotFound).toBe(false);
		}
	);

	it('is false when the search throws', async () => {
		const finder = setup(() => Promise.reject(new Error('made up')));
		await ask(finder, 'zzqx');
		expect(finder.status).toBe('error');
		expect(finder.nameNotFound).toBe(false);
	});

	it('is false for a code no player has, and for part of one', async () => {
		const finder = setup(async () => NOBODY);
		await ask(finder, KIT.code);
		expect(finder.status).toBe('empty');
		expect(finder.nameNotFound).toBe(false);
		await ask(finder, KIT.code.slice(0, -1));
		expect(finder.status).toBe('hint');
		expect(finder.nameNotFound).toBe(false);
	});

	it.each([
		['whole', KIT.code.replaceAll('0', 'O')],
		['whole, with spaces and', KIT.code.replaceAll('0', 'O').replaceAll('-', ' ')],
		['in part', KIT.code.replaceAll('0', 'O').slice(0, -1)]
	])('is false in the record form for a code typed %s with O for 0', async (_, text) => {
		const finder = setup(async () => NOBODY, true);
		expect(looksLikeCode(text)).toBe(false);
		await ask(finder, text);
		expect(finder.nameNotFound).toBe(false);
	});

	it('goes when the text is too short, and when the search is cleared', async () => {
		const finder = setup(async () => NOBODY);
		await ask(finder, 'zzqx');
		finder.query('zz');
		expect(finder.nameNotFound).toBe(false);
		await ask(finder, 'zzqx');
		expect(finder.nameNotFound).toBe(true);
		finder.clear();
		expect(finder.nameNotFound).toBe(false);
	});

	// Text with a digit may be a code the player is still typing, so it gets no invite.
	describe.each([
		['the Players page', false],
		['the record form', true]
	])('on %s', (_, slot) => {
		it.each(['P-7K3M QX9', '7K3M QX9', '4RWN 8T', '4RWO8T', 'P T6BZ ONQ', '4RWN-OTQ', 'zzqx 7'])(
			'is never true for "%s"',
			async (text) => {
				const finder = setup(async () => NOBODY, slot);
				await ask(finder, text);
				expect(finder.pending).toBe(false);
				expect(finder.nameNotFound).toBe(false);
			}
		);

		it.each(['P Smith', 'P-J Harvey', 'Kimberly'])('is true for the name "%s"', async (text) => {
			const finder = setup(async () => NOBODY, slot);
			await ask(finder, text);
			expect(finder.nameNotFound).toBe(true);
		});

		it('goes at once for new text, before its search is sent', async () => {
			const finder = setup(async () => NOBODY, slot);
			await ask(finder, 'zzqx');
			expect(finder.nameNotFound).toBe(true);
			finder.query('Bea Marlowe');
			expect(finder.nameNotFound).toBe(false);
		});
	});
});
