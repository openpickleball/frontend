/** The list of a club's matches (frontend#993): pages, repeats, late answers and the wait after a 429.
 * Made-up clubs and players only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ClubMatches } from './club-matches.svelte.js';
import { clubMatch, deferred, offline, throttled } from './components/clubs-testing.js';
import type { ClubMatchesPage, clubMatches } from './services.js';

const CODE = 'C-TEST-0001';
const rows = (from: number, to: number) =>
	Array.from({ length: to - from + 1 }, (_, i) => clubMatch(from + i));
const page = (items: ClubMatchesPage['items'], count = items.length): ClubMatchesPage => ({
	items,
	count
});
const codes = (list: ClubMatches) => list.items.map((item) => item.code);

const read = vi.fn<typeof clubMatches>();
const made = () => new ClubMatches(CODE, read);
/** The offset of each read. */
const asked = () => read.mock.calls.map(([, offset]) => offset);

beforeEach(() => {
	vi.useFakeTimers();
	read.mockReset();
});
afterEach(() => vi.useRealTimers());

async function loaded(first = page(rows(1, 3))): Promise<ClubMatches> {
	read.mockResolvedValueOnce(first);
	const list = made();
	await list.load();
	return list;
}

it('loads the first page, in the order sent', async () => {
	const list = made();
	read.mockResolvedValueOnce(page([clubMatch(2), clubMatch(1)]));
	const loading = list.load();
	expect(list.status).toBe('loading');
	await loading;
	expect([list.status, codes(list), list.hasMore]).toEqual([
		'ready',
		[clubMatch(2).code, clubMatch(1).code],
		false
	]);
	expect(read.mock.calls[0][0]).toBe(CODE);
	expect(asked()).toEqual([0]);
});

it('says why it failed, and Try again reads the same', async () => {
	read.mockRejectedValueOnce(offline()).mockResolvedValueOnce(page(rows(1, 1)));
	const list = made();
	await list.load();
	expect([list.status, list.message]).toEqual([
		'error',
		"We can't load the matches right now. Check your connection and try again."
	]);
	await list.retry();
	expect([list.status, list.message, list.items.length]).toEqual(['ready', '', 1]);
});

describe('Show more', () => {
	it('adds the next page and gives the first new row', async () => {
		const list = await loaded(page(rows(1, 5), 7));
		expect(list.hasMore).toBe(true);
		read.mockResolvedValueOnce(page(rows(6, 7), 7));
		expect(await list.more()).toBe(5);
		expect(asked()).toEqual([0, 5]);
		expect([list.items.length, list.hasMore]).toEqual([7, false]);
	});

	it('keeps a match once when the list moved, and goes on from what was sent', async () => {
		const list = await loaded(page(rows(1, 5), 11));
		read.mockResolvedValueOnce(page(rows(5, 9), 11));
		expect(await list.more()).toBe(5);
		expect(codes(list)).toEqual(rows(1, 9).map((match) => match.code));
		read.mockResolvedValueOnce(page(rows(10, 10), 11));
		await list.more();
		expect(asked()).toEqual([0, 5, 10]);
		expect(list.hasMore).toBe(false);
	});

	it('gives no row when the page had only repeats', async () => {
		const list = await loaded(page(rows(1, 5), 6));
		read.mockResolvedValueOnce(page(rows(5, 5), 6));
		expect(await list.more()).toBeNull();
		expect([list.items.length, list.hasMore]).toEqual([5, false]);
	});

	it('stops when a page comes back empty', async () => {
		const list = await loaded(page(rows(1, 5), 9));
		read.mockResolvedValueOnce(page([], 9));
		expect(await list.more()).toBeNull();
		expect(list.hasMore).toBe(false);
	});

	it('keeps the rows after a failure, and sends one read per press', async () => {
		const list = await loaded(page(rows(1, 5), 9));
		const answer = deferred<ClubMatchesPage>();
		read.mockReturnValueOnce(answer.promise);
		const first = list.more();
		expect(await list.more()).toBeNull();
		answer.reject(offline());
		expect(await first).toBeNull();
		expect(read).toHaveBeenCalledTimes(2);
		expect([list.items.length, list.moreStatus, list.hasMore]).toEqual([5, 'error', true]);
		expect(list.moreMessage).toContain("We can't load the matches right now.");
	});

	it('does nothing before the list is here, or at its end', async () => {
		expect(await made().more()).toBeNull();
		expect(await (await loaded()).more()).toBeNull();
		expect(read).toHaveBeenCalledTimes(1);
	});
});

it('sends nothing after a 429 until its wait is over, and nothing by itself then', async () => {
	read.mockRejectedValueOnce(throttled()).mockResolvedValueOnce(page(rows(1, 1)));
	const list = made();
	await list.load();
	expect(list.message).toBe('Too many requests. Try again in a minute.');
	await vi.advanceTimersByTimeAsync(20_000);
	await list.retry();
	expect([list.status, list.message]).toEqual([
		'error',
		'Too many requests. Try again in 40 seconds.'
	]);
	await vi.advanceTimersByTimeAsync(60_000);
	expect(read).toHaveBeenCalledTimes(1);
	await list.retry();
	expect([list.status, read.mock.calls.length]).toEqual(['ready', 2]);
});

it('drops an answer that comes after the page is gone, and gives up its request', async () => {
	const answer = deferred<ClubMatchesPage>();
	read.mockReturnValueOnce(answer.promise);
	const list = made();
	const loading = list.load();
	list.cancel();
	expect(read.mock.calls[0][2]?.signal?.aborted).toBe(true);
	answer.resolve(page(rows(1, 1)));
	await loading;
	expect([list.status, list.items]).toEqual(['loading', []]);
});

describe('for Back', () => {
	it('gives the rows back with no read, and Show more goes on after them', async () => {
		const list = await loaded(page(rows(1, 5), 7));
		const again = made();
		again.restore(list.kept!);
		expect([again.status, codes(again), again.hasMore]).toEqual(['ready', codes(list), true]);
		read.mockResolvedValueOnce(page(rows(6, 7), 7));
		await again.more();
		expect(asked()).toEqual([0, 5]);
	});

	it('keeps nothing before the list has loaded, or after it failed', async () => {
		const list = made();
		expect(list.kept).toBeNull();
		read.mockRejectedValueOnce(offline());
		await list.load();
		expect(list.kept).toBeNull();
	});

	it('keeps an empty list too, and the rows after a failed Show more', async () => {
		expect((await loaded(page([]))).kept).not.toBeNull();
		const list = await loaded(page(rows(1, 5), 7));
		read.mockRejectedValueOnce(offline());
		await list.more();
		const again = made();
		again.restore(list.kept!);
		expect([again.items.length, again.hasMore, again.moreStatus]).toEqual([5, true, 'idle']);
	});
});
