import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api/client';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore, type MockMatch } from './store';

// `GET me/insights/milestones` in the mock, after `get_my_milestones` in the backend. Made-up
// players and matches.

useMockApi();

const code = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const [tamsin, oren, bea, kit, rosa] = ['tamsin', 'oren', 'bea', 'kit', 'rosa'].map(code);

let api: Api;

const milestones = () => api.open.GET('/api/v1/me/insights/milestones');

const WON = [{ a: 11, b: 5 }];
const LOST = [{ a: 5, b: 11 }];

/** A confirmed singles match that Tamsin won, a day later than the one before. */
let made = 0;
function match(more: Partial<MockMatch> = {}): MockMatch {
	made += 1;
	return {
		...structuredClone(mockStore.state.matches[0]),
		code: `M-TEST-${made}`,
		status: 'confirmed',
		format: 'singles',
		playedOn: new Date(Date.UTC(2026, 0, made)).toISOString().slice(0, 10),
		teamA: [tamsin],
		teamB: [bea],
		games: WON,
		hold: undefined,
		seq: made,
		...more
	};
}
const times = (count: number, one: (index: number) => MockMatch) =>
	Array.from({ length: count }, (_, index) => one(index));

/** Puts only these matches in the store. */
const only = (...matches: MockMatch[]) => void (mockStore.state.matches = matches);

const reached = (kind: string, target: number, reached_on: string) => ({
	kind,
	target,
	reached_on
});
const next = (kind: string, target: number, count: number) => ({
	kind,
	target,
	count,
	needed: target - count
});
const EMPTY = { state: 'empty', minimum: 1, needed: 1, reached: [], upcoming: [] };

beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
	made = 0;
});

describe('GET me/insights/milestones', () => {
	it('needs a signed-in account', async () => {
		expect((await milestones()).response.status).toBe(401);
	});

	describe('signed in as Tamsin', () => {
		beforeEach(async () => {
			const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
				params: allauthParams,
				body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
			});
			expect(result.response.status).toBe(200);
		});

		it('is never stored', async () => {
			expect((await milestones()).response.headers.get('Cache-Control')).toContain('no-store');
		});

		it('is ready from the first match, with the next one of each kind, closest first', async () => {
			only(match());
			expect((await milestones()).data).toEqual({
				state: 'ready',
				minimum: 1,
				needed: 0,
				reached: [reached('matches', 1, '2026-01-01')],
				upcoming: [
					next('win_streak', 3, 1),
					next('partners', 5, 0),
					next('matches', 10, 1),
					next('opponents', 10, 1)
				]
			});
		});

		it('lists the newest first, and those of one match in the order of the kinds', async () => {
			// The 10th match is the 10th win in a row.
			only(...times(10, () => match()));
			expect((await milestones()).data?.reached).toEqual([
				reached('matches', 10, '2026-01-10'),
				reached('win_streak', 10, '2026-01-10'),
				reached('win_streak', 5, '2026-01-05'),
				reached('win_streak', 3, '2026-01-03'),
				reached('matches', 1, '2026-01-01')
			]);
		});

		it('leaves a kind out of the next ones once its last step is reached', async () => {
			only(...times(10, () => match()));
			const kinds = (await milestones()).data?.upcoming.map((one) => one.kind);
			expect(kinds).not.toContain('win_streak');
			expect(kinds).toHaveLength(3);
		});

		it.each([
			['a loss', LOST],
			['a match with no winner', []]
		])('keeps a run that %s ended, and counts the run now from 0', async (_, games) => {
			only(...times(3, () => match()), match({ games }));
			const { data } = await milestones();
			expect(data?.reached).toContainEqual(reached('win_streak', 3, '2026-01-03'));
			expect(data?.upcoming).toContainEqual(next('win_streak', 5, 0));
		});

		it('reaches a step once, by the first run of wins that got there', async () => {
			only(...times(3, () => match()), match({ games: LOST }), ...times(3, () => match()));
			const runs = (await milestones()).data?.reached.filter((one) => one.kind === 'win_streak');
			expect(runs).toEqual([reached('win_streak', 3, '2026-01-03')]);
		});

		it('counts singles and doubles together, each player once, two new ones at a time', async () => {
			const extra = times(10, () => match()).map((_, index) => `P-EXTRA-${index}`);
			made = 0;
			only(
				// Nine opponents, one of them twice, then two more in one match.
				...times(9, (index) => match({ teamB: [extra[index]], games: LOST })),
				match({ teamB: [extra[0]], games: LOST }),
				match({
					format: 'doubles',
					teamA: [tamsin, oren],
					teamB: [extra[9], kit],
					games: LOST
				}),
				// On the other team.
				match({ format: 'doubles', teamA: [bea, kit], teamB: [rosa, tamsin], games: WON })
			);
			const { data } = await milestones();
			expect(data?.reached).toEqual([
				reached('opponents', 10, '2026-01-11'),
				reached('matches', 10, '2026-01-10'),
				reached('matches', 1, '2026-01-01')
			]);
			expect(data?.upcoming).toEqual([
				next('win_streak', 3, 0),
				next('partners', 5, 2),
				next('opponents', 25, 12),
				next('matches', 50, 12)
			]);
		});

		it('takes the order from the date played, then from the order recorded', async () => {
			const [first, second, third, fourth] = times(4, () => match());
			// On the day of the second, recorded before it: a run of two wins after the loss.
			only(fourth, second, { ...third, playedOn: second.playedOn, seq: 1, games: LOST }, first);
			const { data } = await milestones();
			expect(data?.reached).toEqual([reached('matches', 1, first.playedOn)]);
			expect(data?.upcoming).toContainEqual(next('win_streak', 3, 2));
		});

		it('takes a milestone away, or moves it, when a match stops counting', async () => {
			const matches = times(4, () => match());
			only(...matches);
			matches[0].status = 'voided';
			expect((await milestones()).data?.reached).toEqual([
				reached('win_streak', 3, '2026-01-04'),
				reached('matches', 1, '2026-01-02')
			]);
			matches[1].status = 'disputed';
			expect((await milestones()).data?.reached).toEqual([reached('matches', 1, '2026-01-03')]);
			matches[2].status = 'pending';
			matches[3].hold = { vouched: [], otherVouched: false };
			expect((await milestones()).data).toEqual(EMPTY);
		});

		it('is empty for an account with no player', async () => {
			mockStore.playerByCode(tamsin)!.accountEmail = null;
			expect((await milestones()).data).toEqual(EMPTY);
		});
	});
});
