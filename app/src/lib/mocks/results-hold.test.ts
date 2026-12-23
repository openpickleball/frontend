/**
 * A recorded row that the report says is held has its match on hold, and so has the match it may
 * repeat, as in the backend, where the two always agree. Made-up players.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { Api } from '../api';
import { signedIn } from './event-matches-testing';
import { MANAGER_EMAIL, PLAYERS } from './fixtures';
import { useMockApi } from './node';
import { mockStore } from './store';

useMockApi();
beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-10-20T12:00:00Z') });
});
afterEach(() => vi.useRealTimers());

const HEADER =
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
const [a, b, c] = PLAYERS;
type Player = (typeof PLAYERS)[number];
const row = (x: Player, y: Player, scores: string) =>
	`S,RALLY,,2026-10-10,${x.displayName},${x.code},,,${y.displayName},${y.code},,,${scores},,,,,,,,`;

/** Uploads the rows and gives the stored match of each, with the codes of its warnings. */
async function record(api: Api, ...rows: string[]) {
	const form = new FormData();
	form.set('file', new Blob([[HEADER, ...rows].join('\n')]), 'results.csv');
	const { data } = await api.open.POST('/api/v1/organizer/events/{code}/results-files', {
		params: { path: { code: 'E-SEED-0002' } },
		body: {} as never,
		bodySerializer: () => form
	});
	const file = mockStore.state.resultsFiles!.find((one) => one.code === data!.code)!;
	return file.rows.map((one) => ({
		match: mockStore.matchByCode(one.match!)!,
		warnings: one.warnings.map((warning) => warning.code)
	}));
}

it('holds a match that may repeat an earlier one, and the earlier one', async () => {
	const api = await signedIn(MANAGER_EMAIL);
	const [earlier] = await record(api, row(a, b, '11,7'));
	expect(earlier.match.hold).toBeUndefined();

	// The teams the other way round, with other scores, beside a match of other teams.
	const [repeat, other] = await record(api, row(b, a, '11,3'), row(a, c, '11,3'));
	expect(repeat.warnings).toEqual(['possible_duplicate']);
	const hold = { vouched: [], otherVouched: false };
	expect(repeat.match.hold).toEqual(hold);
	expect(mockStore.matchByCode(earlier.match.code)!.hold).toEqual(hold);
	expect(other.warnings).toEqual([]);
	expect(other.match.hold).toBeUndefined();
});
