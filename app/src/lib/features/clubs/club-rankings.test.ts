/**
 * The rankings of a club, a list for each format (frontend#993): what is read when, and what is kept
 * for Back. Made-up clubs and players only.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { listClubRankings, RankingPage } from '#lib/features/rankings/index.js';
import { ClubRankings } from './club-rankings.svelte.js';
import { deferred, offline } from './components/clubs-testing.js';

const CODE = 'C-TEST-0001';
const read = vi.fn<typeof listClubRankings>();
const page = (name: string, hasMore = false): RankingPage => ({
	entries: [
		{
			rank: 1,
			code: 'P-TEST-0001',
			displayName: name,
			rating: 4.1,
			reliability: 80,
			reliabilityLevel: 'reliable',
			demonstration: true
		}
	],
	hasMore,
	areaTooSmall: false,
	demonstration: true
});
/** The format and offset of each read so far. */
const asked = () => read.mock.calls.map(([, format, offset]) => [format, offset]);
const shown = (rankings: ClubRankings) => rankings.feed.entries.map((entry) => entry.displayName);

beforeEach(() => {
	read.mockReset().mockImplementation(async (_, format) => page(format));
});

async function loaded(...formats: ('doubles' | 'singles')[]) {
	const rankings = new ClubRankings(CODE, read);
	for (const format of formats) await rankings.show(format);
	read.mockClear();
	return rankings;
}

describe('a pick', () => {
	it('reads the club once for each format, and nothing for one that has loaded', async () => {
		const rankings = new ClubRankings(CODE, read);
		await rankings.show('doubles');
		expect(read.mock.calls).toEqual([[CODE, 'doubles', 0]]);
		expect([rankings.format, shown(rankings)]).toEqual(['doubles', ['doubles']]);
		await rankings.show('singles');
		await rankings.show('doubles');
		await rankings.show('singles');
		expect(asked()).toEqual([
			['doubles', 0],
			['singles', 0]
		]);
		expect([rankings.format, shown(rankings)]).toEqual(['singles', ['singles']]);
	});

	it('leaves the read of the other format out, and asks for it only once', async () => {
		const doubles = deferred<RankingPage>();
		read.mockReturnValueOnce(doubles.promise);
		const rankings = new ClubRankings(CODE, read);
		void rankings.show('doubles');
		await rankings.show('singles');
		void rankings.show('doubles');
		expect(rankings.feed.status).toBe('loading');
		doubles.resolve(page('late'));
		await vi.waitFor(() => expect(shown(rankings)).toEqual(['late']));
		expect(read).toHaveBeenCalledTimes(2);
	});

	it('reads a format again that failed', async () => {
		read.mockRejectedValueOnce(offline());
		const rankings = new ClubRankings(CODE, read);
		await rankings.show('doubles');
		await rankings.show('singles');
		await rankings.show('doubles');
		expect(shown(rankings)).toEqual(['doubles']);
		expect(read).toHaveBeenCalledTimes(3);
	});
});

describe('after a change', () => {
	it('reads the picked format again with its rows there, and the other one only once it is picked', async () => {
		const rankings = await loaded('singles', 'doubles');
		const next = deferred<RankingPage>();
		read.mockReturnValueOnce(next.promise);
		rankings.changed();
		expect(asked()).toEqual([['doubles', 0]]);
		expect(shown(rankings)).toEqual(['doubles']);
		next.resolve(page('after'));
		await vi.waitFor(() => expect(shown(rankings)).toEqual(['after']));
		const singles = rankings.show('singles');
		expect([rankings.feed.status, shown(rankings)]).toEqual(['loading', []]);
		await singles;
		expect(asked()).toEqual([
			['doubles', 0],
			['singles', 0]
		]);
	});

	it('drops a read of the other format that was out', async () => {
		const singles = deferred<RankingPage>();
		const rankings = await loaded('doubles');
		read.mockReturnValueOnce(singles.promise);
		void rankings.show('singles');
		await rankings.show('doubles');
		rankings.changed();
		singles.resolve(page('from before'));
		await vi.waitFor(() => expect(rankings.feed.refreshing).toBe(false));
		await rankings.show('singles');
		expect(shown(rankings)).toEqual(['singles']);
	});

	it('reads nothing before a format was picked', () => {
		const rankings = new ClubRankings(CODE, read);
		rankings.changed();
		expect(read).not.toHaveBeenCalled();
	});
});

describe('what is kept', () => {
	it('is every format that has loaded, and shows again with no read', async () => {
		const before = await loaded('doubles', 'singles');
		const rankings = new ClubRankings(CODE, read);
		rankings.restore(before.kept!);
		await rankings.show('singles');
		expect(shown(rankings)).toEqual(['singles']);
		await rankings.show('doubles');
		expect(shown(rankings)).toEqual(['doubles']);
		expect(read).not.toHaveBeenCalled();
	});

	it('leaves out a format that has not loaded, which is read when it is picked', async () => {
		const before = await loaded('doubles');
		read.mockRejectedValueOnce(offline());
		await before.show('singles');
		const kept = before.kept!;
		read.mockClear();
		const rankings = new ClubRankings(CODE, read);
		rankings.restore(kept);
		await rankings.show('doubles');
		expect(read).not.toHaveBeenCalled();
		await rankings.show('singles');
		expect(asked()).toEqual([['singles', 0]]);
	});

	it('is nothing with none loaded, and nothing from before a change while its read is out', async () => {
		expect(new ClubRankings(CODE, read).kept).toBeNull();
		const rankings = await loaded('singles', 'doubles');
		read.mockReturnValueOnce(deferred<RankingPage>().promise);
		rankings.changed();
		expect(rankings.kept).toBeNull();
	});
});

it('drops every answer that is out when it is cancelled', async () => {
	const [doubles, singles] = [deferred<RankingPage>(), deferred<RankingPage>()];
	read.mockReturnValueOnce(doubles.promise).mockReturnValueOnce(singles.promise);
	const rankings = new ClubRankings(CODE, read);
	const out = [rankings.show('doubles'), rankings.show('singles')];
	rankings.cancel();
	doubles.resolve(page('late'));
	singles.resolve(page('late'));
	await Promise.all(out);
	expect(rankings.kept).toBeNull();
});
