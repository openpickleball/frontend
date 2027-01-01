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

it('reads again in the background only once the list was read', async () => {
	await view.readAgain();
	expect(list).not.toHaveBeenCalled();
});

it('keeps the list and its state while it reads again, and when that read fails', async () => {
	list.mockImplementationOnce(async () => gives([OLD]));
	await view.load();
	let fail: (error: Error) => void = () => undefined;
	list.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
	const again = view.readAgain();
	expect([view.status, view.count]).toEqual(['ready', 1]);
	fail(new Error('down'));
	await again;
	expect([view.status, view.count]).toEqual(['ready', 1]);
});

it('says that a read failed to a caller that asked for the list meanwhile', async () => {
	list.mockImplementationOnce(async () => gives([OLD]));
	await view.load();
	let fail: (error: Error) => void = () => undefined;
	list.mockReturnValueOnce(new Promise((_, reject) => (fail = reject)));
	void view.readAgain();
	const read = view.read();
	fail(new Error('down'));
	await expect(read).rejects.toThrow('down');
	expect(list).toHaveBeenCalledTimes(2);
	expect(view.status).toBe('error');
});

it('does not undo a confirm made while the read was out', async () => {
	list.mockImplementationOnce(async () => gives([OLD]));
	await view.load();
	let answer = () => {};
	list.mockImplementationOnce(
		(_states, _offset, options) =>
			new Promise((resolve) => {
				answer = () => {
					// As the service does: the answer goes into the read's own cache.
					options?.cache?.rememberAll([OLD, NEW]);
					resolve({ items: [OLD, NEW], count: 2 });
				};
			})
	);
	const again = view.readAgain();
	cache.remember({ ...OLD, viewerState: 'waiting' });
	answer();
	await again;
	expect(cache.get(OLD.code)?.viewerState).toBe('waiting');
	expect(view.matches.map((match) => match.code)).toEqual([NEW.code]);
});
