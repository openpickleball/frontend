import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PlayerCode } from '#lib/domain/index.js';
import { PLACE_PLAYERS } from '#lib/mocks/fixtures.js';
import { PlacePlayers } from './place-players.svelte.js';
import type { PlaceResult, PlaceSearchFn, PlayerHit, SearchFailure } from './search.js';

const hit = (n: number, demonstration?: boolean): PlayerHit => ({
	code: PLACE_PLAYERS[n % PLACE_PLAYERS.length].code as PlayerCode,
	name: `Player ${n}`,
	...(demonstration === undefined
		? {}
		: {
				ratings: [
					{ format: 'doubles', value: 3.5, reliabilityLevel: 'building' as const, demonstration }
				]
			})
});
const found = (from: number, count: number, more: Partial<PlaceResult> = {}): PlaceResult =>
	({
		ok: true,
		items: Array.from({ length: count }, (_, n) => hit(from + n)),
		sent: count,
		hasMore: false,
		...more
	}) as PlaceResult;
const refused = (kind: SearchFailure, retryAfter: number | null = null): PlaceResult => ({
	ok: false,
	kind,
	retryAfter
});

const AUSTIN = { region: 'Texas', city: 'Austin', q: '' };
const TEXAS = { region: 'Texas', city: '', q: '' };

let answers: ((result: PlaceResult) => void)[];
const search = vi.fn<PlaceSearchFn>();

beforeEach(() => {
	answers = [];
	search.mockReset();
	search.mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-12T18:00:00Z') });
});
afterEach(() => {
	vi.useRealTimers();
});

const once = (result: PlaceResult) => search.mockResolvedValueOnce(result);

describe('PlacePlayers', () => {
	it('starts with nothing, and lists the players in the order sent', async () => {
		const players = new PlacePlayers(search);
		expect(players.status).toBe('idle');
		const asked = players.search(AUSTIN);
		expect(players.status).toBe('loading');
		answers[0](found(5, 3));
		await asked;
		expect(players.status).toBe('ready');
		expect(players.query).toEqual(AUSTIN);
		expect(players.items.map((item) => item.name)).toEqual(['Player 5', 'Player 6', 'Player 7']);
		expect(players.hasMore).toBe(false);
	});

	it('appends the next page at the number the backend sent, unread rows included', async () => {
		once(found(0, 19, { sent: 20, hasMore: true }));
		once(found(19, 4));
		const players = new PlacePlayers(search);
		await players.search(TEXAS);
		expect(await players.more()).toBe(19);
		expect(search.mock.calls[1][0]).toEqual({ ...TEXAS, offset: 20 });
		expect(players.items).toHaveLength(23);
		expect(players.hasMore).toBe(false);
		// Nothing more to read, so nothing is sent.
		expect(await players.more()).toBeNull();
		expect(search).toHaveBeenCalledTimes(2);
	});

	it('stops offering more after an empty page', async () => {
		once(found(0, 20, { hasMore: true }));
		once(found(0, 0, { hasMore: true }));
		const players = new PlacePlayers(search);
		await players.search(TEXAS);
		expect(await players.more()).toBeNull();
		expect(players.hasMore).toBe(false);
	});

	it('keeps the rows when Show more fails, says why, and can try again', async () => {
		once(found(0, 20, { hasMore: true }));
		once(refused('offline'));
		once(found(20, 1));
		const players = new PlacePlayers(search);
		await players.search(TEXAS);
		expect(await players.more()).toBeNull();
		expect(players.items).toHaveLength(20);
		expect(players.moreStatus).toBe('error');
		expect(players.moreMessage).toBe(
			"We can't reach the server. Check your connection and try again."
		);
		expect(await players.more()).toBe(20);
		expect(players.moreStatus).toBe('idle');
		expect(players.moreMessage).toBe('');
	});

	it('lets a new search win over an earlier one, whose answer is dropped and request cancelled', async () => {
		const players = new PlacePlayers(search);
		const first = players.search(AUSTIN);
		const second = players.search(TEXAS);
		expect(search.mock.calls[0][1]?.signal?.aborted).toBe(true);
		answers[1](found(1, 1));
		await second;
		answers[0](found(9, 9));
		await first;
		expect(players.items.map((item) => item.name)).toEqual(['Player 1']);
		expect(players.query).toEqual(TEXAS);
	});

	it('says whether the answer to a search came in, or was dropped', async () => {
		const players = new PlacePlayers(search);
		const first = players.search(AUSTIN);
		const second = players.search(TEXAS);
		answers[1](refused('offline'));
		answers[0](found(0, 1));
		expect(await first).toBe(false);
		// A failure is an answer too.
		expect(await second).toBe(true);
		const third = players.search(AUSTIN);
		answers[2](found(0, 1));
		expect(await third).toBe(true);
		const last = players.search(TEXAS);
		players.cancel();
		answers[3](found(0, 1));
		expect(await last).toBe(false);
	});

	it('drops a page that lands after a new search or after the page is gone', async () => {
		once(found(0, 20, { hasMore: true }));
		const players = new PlacePlayers(search);
		await players.search(TEXAS);
		const more = players.more();
		players.cancel();
		expect(search.mock.calls[1][1]?.signal?.aborted).toBe(true);
		answers[0](found(20, 1));
		expect(await more).toBe('dropped');
		expect(players.items).toHaveLength(20);
	});

	it.each([
		['signed-out', "You're signed out. Sign in again to search."],
		['offline', "We can't reach the server. Check your connection and try again."],
		['held', 'Accept the updated terms at the top of the page, then try again.'],
		['invalid', 'That search is not valid. Try another place or name.'],
		['other', "We couldn't search just now. Try again."]
	] as const)('says why a search was refused: %s', async (kind, message) => {
		once(refused(kind));
		const players = new PlacePlayers(search);
		await players.search(AUSTIN);
		expect(players.status).toBe('error');
		expect(players.message).toBe(message);
	});

	it('says that it could not search when the request threw, or gave only rows it cannot read', async () => {
		search.mockRejectedValueOnce(new Error('boom'));
		const players = new PlacePlayers(search);
		await players.search(AUSTIN);
		expect(players.message).toBe("We couldn't search just now. Try again.");
		once(found(0, 0, { sent: 3 }));
		await players.search(AUSTIN);
		expect(players.status).toBe('error');
	});

	it('waits out a 429: a press before then sends nothing and says how long is left', async () => {
		once(refused('throttled', 18_000));
		const players = new PlacePlayers(search);
		await players.search(AUSTIN);
		expect(players.message).toBe('Too many searches. Try again in 5 hours.');
		vi.setSystemTime(Date.now() + 2 * 3_600_000);
		await players.search(TEXAS);
		expect(search).toHaveBeenCalledTimes(1);
		expect(players.message).toBe('Too many searches. Try again in 3 hours.');
		vi.setSystemTime(Date.now() + 3 * 3_600_000);
		once(found(0, 1));
		await players.search(TEXAS);
		expect(search).toHaveBeenCalledTimes(2);
		expect(players.status).toBe('ready');
	});

	it('waits a minute when the backend gave no wait', async () => {
		once(refused('throttled'));
		const players = new PlacePlayers(search);
		await players.search(AUSTIN);
		expect(players.message).toBe('Too many searches. Try again in a minute.');
		vi.setSystemTime(Date.now() + 61_000);
		once(found(0, 1));
		await players.search(AUSTIN);
		expect(players.status).toBe('ready');
	});

	it('shares the wait between a search and Show more', async () => {
		once(found(0, 20, { hasMore: true }));
		once(refused('throttled', 7_200));
		const players = new PlacePlayers(search);
		await players.search(TEXAS);
		await players.more();
		expect(players.moreMessage).toBe('Too many searches. Try again in 2 hours.');
		await players.more();
		await players.search(AUSTIN);
		expect(search).toHaveBeenCalledTimes(2);
		expect(players.message).toBe('Too many searches. Try again in 2 hours.');
	});

	it('says that ratings are a demonstration only when one shown is', async () => {
		once({ ok: true, items: [hit(0)], sent: 1, hasMore: true });
		once({ ok: true, items: [hit(1, true)], sent: 1, hasMore: false });
		const players = new PlacePlayers(search);
		await players.search(TEXAS);
		expect(players.demonstration).toBe(false);
		await players.more();
		expect(players.demonstration).toBe(true);
	});

	it('gives back a kept list with no read, and Show more goes on from there', async () => {
		once(found(0, 19, { sent: 20, hasMore: true }));
		const players = new PlacePlayers(search);
		expect(players.kept).toBeNull();
		await players.search(TEXAS);
		const kept = players.kept!;

		const later = new PlacePlayers(search);
		later.restore(kept);
		expect(later.status).toBe('ready');
		expect(later.items).toHaveLength(19);
		expect(later.query).toEqual(TEXAS);
		once(found(20, 1));
		await later.more();
		expect(search).toHaveBeenCalledTimes(2);
		expect(search.mock.calls[1][0]).toEqual({ ...TEXAS, offset: 20 });
	});
});
