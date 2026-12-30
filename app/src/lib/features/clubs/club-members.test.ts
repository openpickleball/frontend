/** The list of a club's members (frontend#993): pages, the search and the wait after a 429. Made-up
 * clubs and players only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClubMembers } from './club-members.svelte.js';
import { deferred, offline, throttled } from './components/clubs-testing.js';
import type { ClubMembersPage, clubMembers } from './services.js';

const CODE = 'C-TEST-0001';
const row = (n: number, name = `Player ${n}`) => ({ code: `P-TEST-${n}`, display_name: name });
const rows = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, i) => row(from + i));
const page = (items: ClubMembersPage['items'], count = items.length): ClubMembersPage => ({
	items,
	count
});
const codes = (list: ClubMembers) => list.items.map((item) => item.code);

const read = vi.fn<typeof clubMembers>();
const made = () => new ClubMembers(CODE, read);
/** What each read asked for. */
const asked = () => read.mock.calls.map(([, query]) => query);
/** The pause after typing is over, and the answer is in. */
const pause = () => vi.advanceTimersByTimeAsync(300);

beforeEach(() => {
	vi.useFakeTimers();
	read.mockReset();
});
afterEach(() => vi.useRealTimers());

async function loaded(first = page(rows(1, 3))): Promise<ClubMembers> {
	read.mockResolvedValueOnce(first);
	const list = made();
	await list.load();
	return list;
}

it('loads the first page, in the order sent', async () => {
	const list = made();
	read.mockResolvedValueOnce(page([row(2, 'Ada'), row(1, 'Bo')]));
	const loading = list.load();
	expect(list.status).toBe('loading');
	await loading;
	expect([list.status, codes(list), list.hasMore]).toEqual([
		'ready',
		['P-TEST-2', 'P-TEST-1'],
		false
	]);
	expect(read.mock.calls[0][0]).toBe(CODE);
	expect(asked()).toEqual([{}]);
	expect(list.found).toBeNull();
});

it('says why it failed, and Try again reads the same', async () => {
	read.mockRejectedValueOnce(offline()).mockResolvedValueOnce(page(rows(1, 1)));
	const list = made();
	await list.load();
	expect([list.status, list.message]).toEqual([
		'error',
		"We can't load the members right now. Check your connection and try again."
	]);
	await list.retry();
	expect([list.status, list.message, codes(list)]).toEqual(['ready', '', ['P-TEST-1']]);
});

describe('Show more', () => {
	it('adds the next page and gives the first new row', async () => {
		const list = await loaded(page(rows(1, 20), 23));
		expect(list.hasMore).toBe(true);
		read.mockResolvedValueOnce(page(rows(21, 23), 23));
		expect(await list.more()).toBe(20);
		expect(asked()[1]).toEqual({ offset: 20 });
		expect([list.items.length, list.hasMore]).toEqual([23, false]);
	});

	it('keeps a member once when the list moved between two pages, and goes on from what was sent', async () => {
		const list = await loaded(page(rows(1, 20), 41));
		read.mockResolvedValueOnce(page([row(20), ...rows(21, 39)], 41));
		expect(await list.more()).toBe(20);
		expect(list.items).toHaveLength(39);
		expect(new Set(codes(list)).size).toBe(39);
		read.mockResolvedValueOnce(page([row(40)], 41));
		await list.more();
		expect(asked()[2]).toEqual({ offset: 40 });
		expect(list.hasMore).toBe(false);
	});

	it('stops when a page comes back empty', async () => {
		const list = await loaded(page(rows(1, 20), 25));
		read.mockResolvedValueOnce(page([], 25));
		expect(await list.more()).toBeNull();
		expect(list.hasMore).toBe(false);
	});

	it('keeps the rows after a failure, and sends one read per press', async () => {
		const list = await loaded(page(rows(1, 20), 25));
		const answer = deferred<ClubMembersPage>();
		read.mockReturnValueOnce(answer.promise);
		const first = list.more();
		expect(await list.more()).toBeNull();
		answer.reject(offline());
		expect(await first).toBeNull();
		expect(read).toHaveBeenCalledTimes(2);
		expect([list.items.length, list.moreStatus, list.hasMore]).toEqual([20, 'error', true]);
	});
});

describe('the search', () => {
	it('waits for a pause, then asks once for the last text', async () => {
		const list = await loaded();
		for (const text of ['qui', 'quil', ' quill ']) list.query(text);
		await vi.advanceTimersByTimeAsync(299);
		expect(read).toHaveBeenCalledOnce();
		read.mockResolvedValueOnce(page([row(9, 'Oren Quill')]));
		await vi.advanceTimersByTimeAsync(1);
		expect(asked().slice(1)).toEqual([{ q: 'quill' }]);
		expect([codes(list), list.found, list.pending]).toEqual([['P-TEST-9'], 1, false]);
	});

	it('asks nothing under 3 characters, and brings the whole list back with no read', async () => {
		const list = await loaded();
		list.query('qu');
		await pause();
		expect(read).toHaveBeenCalledOnce();
		read.mockResolvedValueOnce(page([]));
		list.query('quill');
		await pause();
		expect([list.status, codes(list), list.found]).toEqual(['ready', [], 0]);
		list.query('');
		expect([codes(list), list.found]).toEqual([['P-TEST-1', 'P-TEST-2', 'P-TEST-3'], null]);
		expect(read).toHaveBeenCalledTimes(2);
	});

	it('drops a late answer to older text, and cancels its request', async () => {
		const list = await loaded();
		const late = deferred<ClubMembersPage>();
		read.mockReturnValueOnce(late.promise).mockResolvedValueOnce(page([row(8, 'Bea Sorrel')]));
		list.query('quill');
		await pause();
		list.query('sorrel');
		expect(read.mock.calls[1][2]?.signal?.aborted).toBe(true);
		await pause();
		late.resolve(page([row(9, 'Oren Quill')]));
		await pause();
		expect(codes(list)).toEqual(['P-TEST-8']);
	});

	it('pages through what matches', async () => {
		const list = await loaded();
		read.mockResolvedValueOnce(page(rows(1, 20), 21));
		list.query('player');
		await pause();
		read.mockResolvedValueOnce(page(rows(21, 21), 21));
		await list.more();
		expect(asked()[2]).toEqual({ q: 'player', offset: 20 });
		expect(list.found).toBe(21);
	});

	it('asks nothing again for the same text with a space more', async () => {
		const list = await loaded();
		read.mockResolvedValueOnce(page([row(9)]));
		list.query('quill');
		await pause();
		list.query('quill ');
		await pause();
		expect(read).toHaveBeenCalledTimes(2);
	});

	it('answers the text when the first page of the whole list never came', async () => {
		const first = deferred<ClubMembersPage>();
		read.mockReturnValueOnce(first.promise).mockResolvedValueOnce(page([row(9)]));
		const list = made();
		void list.load();
		list.query('quill');
		await pause();
		expect(codes(list)).toEqual(['P-TEST-9']);
		read.mockResolvedValueOnce(page(rows(1, 2)));
		list.query('');
		await pause();
		expect(codes(list)).toEqual(['P-TEST-1', 'P-TEST-2']);
	});
});

describe('the length of the text', () => {
	it('counts characters, as the backend does', async () => {
		const list = await loaded();
		// Two emoji are four UTF-16 units and two characters.
		list.query('🎾🎾');
		await pause();
		expect([read.mock.calls.length, list.pending]).toEqual([1, false]);
		read.mockResolvedValueOnce(page([row(9)]));
		list.query('🎾🎾🎾');
		await pause();
		expect(asked()[1]).toEqual({ q: '🎾🎾🎾' });
	});

	it('counts them the same when a list comes back', () => {
		const again = made();
		const rows = { items: [row(1)], sent: 1, count: 1, hasMore: false };
		again.restore({ text: '🎾🎾', rows, all: rows });
		expect([again.text, again.found]).toEqual(['🎾🎾', null]);
	});
});

describe('after a 429', () => {
	it('says when to try again, sends nothing until then, and nothing by itself', async () => {
		const list = await loaded();
		read.mockRejectedValueOnce(throttled());
		list.query('quill');
		await pause();
		expect([list.status, list.message]).toEqual([
			'error',
			'Too many requests. Try again in a minute.'
		]);
		await vi.advanceTimersByTimeAsync(20_000);
		list.query('sorrel');
		await pause();
		await list.retry();
		expect(list.message).toBe('Too many requests. Try again in 40 seconds.');
		await vi.advanceTimersByTimeAsync(120_000);
		expect(read).toHaveBeenCalledTimes(2);
		read.mockResolvedValueOnce(page([row(8)]));
		await list.retry();
		expect([list.status, asked()[2]]).toEqual(['ready', { q: 'sorrel' }]);
	});

	it('still shows the whole list, which needs no read', async () => {
		const list = await loaded();
		read.mockRejectedValueOnce(throttled());
		list.query('quill');
		await pause();
		list.query('');
		expect([list.status, list.items.length]).toEqual(['ready', 3]);
	});
});

describe('after a change', () => {
	it('reads the list again with the rows as they are, and forgets the old whole list', async () => {
		const list = await loaded();
		read.mockResolvedValueOnce(page([row(2)]));
		list.query('player 2');
		await pause();
		const again = deferred<ClubMembersPage>();
		read.mockReturnValueOnce(again.promise);
		void list.reload();
		expect([list.status, codes(list)]).toEqual(['ready', ['P-TEST-2']]);
		expect(asked()[2]).toEqual({ q: 'player 2' });
		again.resolve(page([]));
		await vi.advanceTimersByTimeAsync(0);
		expect(list.found).toBe(0);
		read.mockResolvedValueOnce(page(rows(1, 4)));
		list.query('');
		await pause();
		expect(list.items).toHaveLength(4);
	});

	it('drops what an old search found while the whole list is read again', async () => {
		const list = await loaded();
		read.mockResolvedValueOnce(page([]));
		list.query('quill');
		await pause();
		read.mockResolvedValueOnce(page([]));
		await list.reload();
		const whole = deferred<ClubMembersPage>();
		read.mockReturnValueOnce(whole.promise);
		list.query('');
		expect(list.pending).toBe(true);
		whole.resolve(page(rows(1, 3)));
		await vi.advanceTimersByTimeAsync(0);
		expect([list.pending, list.found, list.items.length]).toEqual([false, null, 3]);
	});

	it('shows a failure in place of rows that may be old', async () => {
		const list = await loaded();
		read.mockRejectedValueOnce(offline());
		await list.reload();
		expect([list.status, codes(list)]).toEqual(['error', []]);
	});
});

describe('Back', () => {
	it('brings back the text, every row and the whole list, with no read', async () => {
		const list = await loaded();
		read.mockResolvedValueOnce(page(rows(1, 20), 25));
		list.query('player');
		await pause();
		const kept = list.kept;
		const again = made();
		again.restore(kept!);
		expect([again.text, again.status, again.items.length, again.found]).toEqual([
			'player',
			'ready',
			20,
			25
		]);
		read.mockResolvedValueOnce(page(rows(21, 25), 25));
		await again.more();
		expect(asked()[2]).toEqual({ q: 'player', offset: 20 });
		again.query('');
		expect(again.items).toHaveLength(3);
		expect(read).toHaveBeenCalledTimes(3);
	});

	it('keeps nothing while a read is out or failed', async () => {
		const list = await loaded();
		list.query('quill');
		expect(list.kept).toBeNull();
		read.mockRejectedValueOnce(offline());
		await pause();
		expect(list.kept).toBeNull();
	});
});

it('changes nothing after the page went', async () => {
	const list = await loaded();
	list.query('quill');
	list.cancel();
	await pause();
	expect(read).toHaveBeenCalledOnce();
	const late = deferred<ClubMembersPage>();
	read.mockReturnValueOnce(late.promise);
	const loading = list.load();
	list.cancel();
	late.resolve(page(rows(1, 1)));
	await loading;
	expect(list.items).toEqual([]);
});
