/** Reading the bell's list again because a match changed outside it. */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { buildCode, type Match, type MatchCode } from '#lib/domain/index.js';
import { MatchCache } from './cache.svelte.js';
import { NeedsYouView } from './needs-you.svelte.js';
import * as services from './services.js';
import { TAMSIN, viewerMatch } from './testing.js';

vi.mock('./services.js', async (importOriginal) => ({
	...(await importOriginal<typeof import('./services.js')>()),
	listMyMatches: vi.fn()
}));
const list = vi.mocked(services.listMyMatches);
const OLD = viewerMatch({}, { code: buildCode('match', '00000000001') as MatchCode });
const NEW = viewerMatch({}, { code: buildCode('match', '00000000002') as MatchCode });

let cache: MatchCache;
let view: NeedsYouView;
const gives = (items: Match[]) => {
	cache.rememberAll(items);
	return { items, count: items.length };
};

beforeEach(() => {
	cache = new MatchCache(() => TAMSIN);
	view = new NeedsYouView(cache);
});
afterEach(() => vi.resetAllMocks());

it('asks nothing while nobody has read the list, as for an account with no player', async () => {
	await view.refresh();
	expect(list).not.toHaveBeenCalled();
});

it('drops a read that started before the change, and reads the list again', async () => {
	let early: (page: { items: Match[]; count: number }) => void = () => undefined;
	list.mockReturnValueOnce(new Promise((resolve) => (early = resolve)));
	const first = view.load();
	list.mockImplementationOnce(async () => gives([NEW]));
	await view.refresh();
	early(gives([OLD]));
	await first;
	expect(list).toHaveBeenCalledTimes(2);
	expect(view.matches.map((match) => match.code)).toEqual([NEW.code]);
	expect(view.status).toBe('ready');
});
