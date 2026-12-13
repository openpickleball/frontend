/**
 * The mock of an organizer's Event matches (plan `organizer-event-matches`), through the real
 * client: `list_event_matches`, `create_event_match`, `correct_event_match` and
 * `void_event_match`. The order of the checks, the codes and the messages are the backend's at
 * v0.1.3 (`apps/matches/api.py`, `organizer_change_refusal` in `apps/matches/permissions.py`).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api';
import { buildCode } from '../domain/codes';
import {
	COUNTED_EVENT_MATCH,
	MANAGER_EMAIL,
	ORGANIZER_EMAIL,
	TWO_FACTOR_EMAIL,
	VERIFIED_EMAIL
} from './fixtures';
import {
	DAY_AFTER,
	DISPUTED,
	DURING,
	LAST_DAY,
	LEAGUE,
	adminWithTwoFactor,
	codeOf,
	leagueMatch,
	newMatch,
	signedIn,
	tamsinAsMember,
	type NewMatch
} from './event-matches-testing';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: DURING });
});
afterEach(() => {
	vi.useRealTimers();
});

const TRIAL =
	'Your organizer is in its trial, or the match was recorded during it, so it cannot be changed here.';

const list = (api: Api, query: { limit?: number; offset?: number } = {}, code = LEAGUE) =>
	api.open.GET('/api/v1/organizer/events/{code}/matches', { params: { path: { code }, query } });
const add = (api: Api, body: NewMatch = newMatch(), code = LEAGUE) =>
	api.open.POST('/api/v1/organizer/events/{code}/matches', { params: { path: { code } }, body });
const correct = (api: Api, code: string, body: Partial<NewMatch> & { reason?: string } = {}) =>
	api.open.POST('/api/v1/organizer/matches/{code}/correction', {
		params: { path: { code } },
		body: { ...newMatch(), reason: 'The score sheet says so.', ...body }
	});
const voidMatch = (api: Api, code: string, reason: unknown = 'It was a practice game.') =>
	api.open.POST('/api/v1/organizer/matches/{code}/void', {
		params: { path: { code } },
		body: { reason: reason as string }
	});

type Answer = { response: Response; error?: unknown; data?: unknown };
const refusal = (answer: Answer) => {
	const error = answer.error as { code: string; message: string; errors: { code: string }[] };
	return { status: answer.response.status, code: error?.code };
};
const issues = (answer: Answer) =>
	(answer.error as { errors: { field: string; code: string; message: string }[] }).errors;

describe('list_event_matches', () => {
	it("lists the event's matches in any status, newest first, with the results file", async () => {
		leagueMatch('AAAAAAAAAA1', { status: 'voided', resultsFile: 'F-MOCK-0007' });
		const answer = await list(await signedIn(adminWithTwoFactor()));
		expect(answer.response.status).toBe(200);
		expect(answer.data!.count).toBe(3);
		expect(answer.data!.items.map((m) => [m.code, m.status, m.results_file])).toEqual([
			[buildCode('match', 'AAAAAAAAAA1'), 'voided', 'F-MOCK-0007'],
			[DISPUTED, 'disputed', null],
			[buildCode('match', COUNTED_EVENT_MATCH), 'confirmed', null]
		]);
	});

	it('pages with limit and offset', async () => {
		const answer = await list(await signedIn(adminWithTwoFactor()), { limit: 1, offset: 1 });
		expect(answer.data!.count).toBe(2);
		expect(answer.data!.items).toHaveLength(1);
		expect(answer.data!.items[0].status).toBe('confirmed');
	});

	it('works during the trial', async () => {
		expect((await list(await signedIn(MANAGER_EMAIL))).response.status).toBe(200);
	});

	it('is a 401 signed out, and a 404 for a member without two-factor, a non-member and an unknown event', async () => {
		expect((await list(cookieJarApi())).response.status).toBe(401);
		expect((await list(await signedIn(ORGANIZER_EMAIL))).response.status).toBe(404);
		expect((await list(await signedIn(TWO_FACTOR_EMAIL))).response.status).toBe(404);
		const api = await signedIn(adminWithTwoFactor());
		expect((await list(api, {}, 'E-NONE-0000')).response.status).toBe(404);
	});

	it('has the matches a results file recorded, pending when the organizer is in its trial', async () => {
		const HEADER =
			'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
		const row = (date: string) =>
			`S,SIDEOUT,,${date},Oren Quill,${codeOf('oren')},,,Kit Ashdown,${codeOf('kit')},,,11,7,,,,,,,,`;
		const upload = async (email: string, date: string) => {
			const api = await signedIn(email);
			const form = new FormData();
			form.set('file', new Blob([`${HEADER}\n${row(date)}`]), 'results.csv');
			const sent = await api.open.POST('/api/v1/organizer/events/{code}/results-files', {
				params: { path: { code: LEAGUE } },
				body: { file: 'results.csv' },
				bodySerializer: () => form
			});
			const items = (await list(api)).data!.items;
			return items.find((m) => m.results_file === sent.data!.code);
		};
		expect(await upload(adminWithTwoFactor(), '2026-11-15')).toMatchObject({
			status: 'confirmed',
			format: 'singles',
			played_on: '2026-11-15',
			games: [{ number: 1, team_a: 11, team_b: 7 }]
		});
		expect(await upload(MANAGER_EMAIL, '2026-11-16')).toMatchObject({ status: 'pending' });
	});
});

describe('create_event_match', () => {
	it('adds a confirmed match under the event, and tells its players', async () => {
		const answer = await add(await signedIn(adminWithTwoFactor()));
		expect(answer.response.status).toBe(201);
		expect(answer.data).toMatchObject({
			status: 'confirmed',
			my_team: null,
			event: { code: LEAGUE },
			played_on: '2026-11-20'
		});
		expect(answer.data).not.toHaveProperty('results_file');
		const told = mockStore.state.notifications!.filter((n) => n.match === answer.data!.code);
		expect(told.map((n) => [n.kind, n.email]).sort()).toEqual([
			['match_recorded', 'bea@example.com'],
			['match_recorded', 'kit@example.com'],
			['match_recorded', 'oren@example.com'],
			['match_recorded', VERIFIED_EMAIL]
		]);
	});

	it('confirms a pending match of the event it repeats, with 200, and again on a retry', async () => {
		const pending = leagueMatch('AAAAAAAAAA2', { status: 'pending' });
		const api = await signedIn(adminWithTwoFactor());
		const body = newMatch({
			played_on: pending.playedOn,
			team_a: pending.teamB,
			team_b: pending.teamA,
			games: pending.games.map((g) => ({ team_a: g.b, team_b: g.a }))
		});
		for (const answer of [await add(api, body), await add(api, body)]) {
			expect(answer.response.status).toBe(200);
			expect(answer.data).toMatchObject({ code: pending.code, status: 'confirmed' });
		}
	});

	it("confirms the players' own report with 200, and leaves it without the event", async () => {
		const own = leagueMatch('AAAAAAAAAA3', {
			status: 'pending',
			event: undefined,
			club: undefined,
			submittedBy: VERIFIED_EMAIL
		});
		const api = await signedIn(adminWithTwoFactor());
		const answer = await add(
			api,
			newMatch({
				played_on: own.playedOn,
				team_a: own.teamA,
				team_b: own.teamB,
				games: own.games.map((g) => ({ team_a: g.a, team_b: g.b }))
			})
		);
		expect(answer.response.status).toBe(200);
		expect(answer.data).toMatchObject({ code: own.code, status: 'confirmed', event: null });
		expect((await list(api)).data!.items.map((m) => m.code)).not.toContain(own.code);
		expect(refusal(await voidMatch(api, own.code)).status).toBe(404);
	});

	it('refuses a repeat of a match that is not pending, naming it only to who may know it', async () => {
		const first = await add(await signedIn(adminWithTwoFactor()));
		const again = await add(await signedIn(ORGANIZER_EMAIL));
		expect(refusal(again)).toEqual({ status: 409, code: 'duplicate_match' });
		expect(issues(again)[0]).toMatchObject({
			message: `This match was already submitted as ${first.data!.code}.`,
			existing_code: first.data!.code
		});
		const theirs = leagueMatch('AAAAAAAAAA4', { submittedBy: MANAGER_EMAIL });
		const hidden = await add(
			await signedIn(ORGANIZER_EMAIL),
			newMatch({
				played_on: theirs.playedOn,
				team_a: theirs.teamA,
				team_b: theirs.teamB,
				games: theirs.games.map((g) => ({ team_a: g.a, team_b: g.b }))
			})
		);
		expect(issues(hidden)).toEqual([
			{
				field: 'match',
				code: 'duplicate_match',
				message: 'This match was already submitted.'
			}
		]);
	});

	it('refuses a repeat of a pending trial match, and of one the member played whose dispute was settled', async () => {
		const repeat = (m: ReturnType<typeof leagueMatch>) =>
			newMatch({
				played_on: m.playedOn,
				team_a: m.teamA,
				team_b: m.teamB,
				games: m.games.map((g) => ({ team_a: g.a, team_b: g.b }))
			});
		const trial = leagueMatch('AAAAAAAAAA5', { status: 'pending', trial: true });
		const api = await signedIn(adminWithTwoFactor());
		expect(refusal(await add(api, repeat(trial)))).toEqual({
			status: 409,
			code: 'duplicate_match'
		});
		const settled = leagueMatch('AAAAAAAAAA6', { status: 'voided', settledDispute: true });
		const pending = leagueMatch('AAAAAAAAAA7', {
			status: 'pending',
			corrects: settled.code,
			playedOn: '2026-11-19',
			teamA: [codeOf('tamsin'), codeOf('oren')]
		});
		expect(refusal(await add(await signedIn(tamsinAsMember()), repeat(pending)))).toEqual({
			status: 409,
			code: 'duplicate_match'
		});
		expect((await add(await signedIn(ORGANIZER_EMAIL), repeat(pending))).response.status).toBe(200);
	});

	it('checks the body, then the two-factor step, then the event, then the trial and the window', async () => {
		const api = await signedIn(adminWithTwoFactor());
		mockStore.ageSteps();
		const bad = { ...newMatch(), played_on: 'soon' };
		expect((await add(api, bad, 'E-NONE-0000')).response.status).toBe(422);
		expect(refusal(await add(api, newMatch(), 'E-NONE-0000'))).toEqual({
			status: 403,
			code: 'reauthentication_required'
		});
		const fresh = await signedIn(ORGANIZER_EMAIL);
		expect((await add(fresh, newMatch(), 'E-NONE-0000')).response.status).toBe(404);
		vi.setSystemTime(DAY_AFTER);
		const manager = await add(await signedIn(MANAGER_EMAIL), newMatch({ team_a: ['nobody'] }));
		expect(manager.error).toMatchObject({ code: 'organizer_trial', message: TRIAL });
	});

	it('takes a match on day 30 after the event ends, and refuses one on day 31', async () => {
		const email = adminWithTwoFactor();
		vi.setSystemTime(LAST_DAY);
		expect(
			(await add(await signedIn(email), newMatch({ played_on: '2026-12-14' }))).response.status
		).toBe(201);
		vi.setSystemTime(DAY_AFTER);
		// Before the players are read.
		const late = await add(await signedIn(email), newMatch({ team_a: ['nobody'] }));
		expect(refusal(late)).toEqual({ status: 409, code: 'change_window_closed' });
	});

	it('refuses unknown and inactive players, then a date outside the event', async () => {
		vi.setSystemTime(new Date('2026-11-20T12:00:00Z'));
		const api = await signedIn(adminWithTwoFactor());
		const unknown = await add(api, newMatch({ team_a: ['nobody', codeOf('saul')] }));
		expect(unknown.response.status).toBe(422);
		expect(issues(unknown).map((i) => [i.field, i.code])).toEqual([
			['body.team_a.0', 'unknown_player'],
			['body.team_a.1', 'unknown_player']
		]);
		for (const played_on of ['2026-11-01', '2026-10-30']) {
			expect(issues(await add(api, newMatch({ played_on })))).toEqual([
				{
					field: 'body.played_on',
					code: 'outside_event_dates',
					message: "The date played must fall within the event's dates."
				}
			]);
		}
		// A day still to come has its own issue, and only that one.
		const ahead = issues(await add(api, newMatch({ played_on: '2027-02-01' })));
		expect(ahead.map((i) => i.field)).toEqual(['body.played_on']);
		expect(ahead[0].code).not.toBe('outside_event_dates');
	});
});

describe('correct_event_match', () => {
	it('voids the match and gives the correction, confirmed, with other players', async () => {
		const old = leagueMatch('BBBBBBBBBB1');
		const api = await signedIn(adminWithTwoFactor());
		const answer = await correct(api, old.code, {
			team_a: [codeOf('tamsin'), codeOf('oren')],
			team_b: [codeOf('kit'), codeOf('nell')]
		});
		expect(answer.response.status).toBe(200);
		expect(answer.data!.code).not.toBe(old.code);
		expect(answer.data).toMatchObject({ status: 'confirmed', event: { code: LEAGUE } });
		expect(mockStore.matchByCode(old.code)!.status).toBe('voided');
		const told = (code: string) =>
			mockStore.state
				.notifications!.filter((n) => n.match === code)
				.map((n) => `${n.kind} ${n.email}`)
				.sort();
		expect(told(old.code)).toEqual(['match_voided bea@example.com']);
		expect(told(answer.data!.code)).toHaveLength(4);
	});

	it('changes the format', async () => {
		const old = leagueMatch('BBBBBBBBBB2');
		const answer = await correct(await signedIn(adminWithTwoFactor()), old.code, {
			format: 'singles',
			team_a: [codeOf('bea')],
			team_b: [codeOf('kit')]
		});
		expect(answer.data).toMatchObject({ format: 'singles', status: 'confirmed' });
	});

	it('keeps a pending match pending, and confirms a disputed one', async () => {
		const pending = leagueMatch('BBBBBBBBBB3', { status: 'pending' });
		const api = await signedIn(adminWithTwoFactor());
		expect((await correct(api, pending.code)).data).toMatchObject({ status: 'pending' });
		const settled = await correct(api, DISPUTED, { played_on: '2026-11-05' });
		expect(settled.data).toMatchObject({ status: 'confirmed' });
	});

	it('keeps the scoring left out, and takes the same match again', async () => {
		const old = leagueMatch('BBBBBBBBBB4', { winBy: 1, scoringType: 'rally' });
		const answer = await correct(await signedIn(adminWithTwoFactor()), old.code, {
			played_on: old.playedOn,
			team_a: old.teamA,
			team_b: old.teamB,
			games: old.games.map((g) => ({ team_a: g.a, team_b: g.b }))
		});
		expect(answer.data).toMatchObject({ win_by: 1, scoring_type: 'rally', status: 'confirmed' });
	});

	it("keeps the match's own inactive player, and takes no other", async () => {
		const old = leagueMatch('BBBBBBBBBB5', { teamB: [codeOf('kit'), codeOf('saul')] });
		const other = leagueMatch('BBBBBBBBBB6', { playedOn: '2026-11-21' });
		const api = await signedIn(adminWithTwoFactor());
		const team_b = [codeOf('kit'), codeOf('saul')];
		expect((await correct(api, old.code, { team_b })).response.status).toBe(200);
		const refused = await correct(api, other.code, { team_b, played_on: '2026-11-22' });
		expect(issues(refused).map((i) => i.field)).toEqual(['body.team_b.1']);
	});

	it('refuses the repeat of another match, and changes nothing then', async () => {
		const old = leagueMatch('BBBBBBBBBB7');
		const api = await signedIn(adminWithTwoFactor());
		await add(api);
		expect(refusal(await correct(api, old.code))).toEqual({
			status: 409,
			code: 'duplicate_match'
		});
		expect(mockStore.matchByCode(old.code)!.status).toBe('confirmed');
	});

	it('checks the reason, then the step, then the match, then voided before the players', async () => {
		const gone = leagueMatch('BBBBBBBBBB8', { status: 'voided' });
		const email = adminWithTwoFactor();
		const api = await signedIn(email);
		mockStore.ageSteps();
		const unknown = buildCode('match', 'ZZZZZZZZZZZ');
		expect(issues(await correct(api, unknown, { reason: '  ' }))).toEqual([
			{ field: 'body.reason', code: 'blank', message: 'Give a reason.' }
		]);
		expect(refusal(await correct(api, unknown)).code).toBe('reauthentication_required');
		const fresh = await signedIn(email);
		expect((await correct(fresh, unknown)).response.status).toBe(404);
		expect(refusal(await correct(fresh, gone.code, { team_a: ['nobody'] }))).toEqual({
			status: 409,
			code: 'conflict'
		});
	});

	it('is a 404 for a member who played the disputed match, or joins one whose dispute was settled', async () => {
		const settled = leagueMatch('BBBBBBBBBB9', { settledDispute: true });
		const plain = leagueMatch('BBBBBBBBBC1', { playedOn: '2026-11-22' });
		const api = await signedIn(tamsinAsMember());
		expect((await correct(api, DISPUTED)).response.status).toBe(404);
		// The default correction adds Tamsin.
		expect((await correct(api, settled.code)).response.status).toBe(404);
		expect((await correct(api, plain.code)).response.status).toBe(200);
	});
});

describe('void_event_match', () => {
	it('voids a pending, a confirmed and a disputed match, and tells the active players', async () => {
		const pending = leagueMatch('CCCCCCCCCC1', { status: 'pending' });
		const confirmed = leagueMatch('CCCCCCCCCC2', { teamB: [codeOf('kit'), codeOf('saul')] });
		const api = await signedIn(adminWithTwoFactor());
		for (const code of [pending.code, confirmed.code, DISPUTED]) {
			const answer = await voidMatch(api, code);
			expect(answer.response.status).toBe(200);
			expect(answer.data).toMatchObject({ code, status: 'voided' });
		}
		const told = mockStore.state.notifications!.filter((n) => n.match === confirmed.code);
		expect(told.map((n) => [n.kind, n.email]).sort()).toEqual([
			['match_voided', 'bea@example.com'],
			['match_voided', 'kit@example.com'],
			['match_voided', 'oren@example.com']
		]);
	});

	it('is a conflict the second time', async () => {
		const match = leagueMatch('CCCCCCCCCC3');
		const api = await signedIn(adminWithTwoFactor());
		await voidMatch(api, match.code);
		const again = await voidMatch(api, match.code);
		expect(refusal(again)).toEqual({ status: 409, code: 'conflict' });
	});

	it('refuses a match recorded during the trial after the trial ended', async () => {
		const match = leagueMatch('CCCCCCCCCC4', { trial: true });
		const answer = await voidMatch(await signedIn(adminWithTwoFactor()), match.code);
		expect(answer.error).toMatchObject({ code: 'organizer_trial', message: TRIAL });
	});

	it('refuses in the trial and after the window, before it says the match is voided', async () => {
		const gone = leagueMatch('CCCCCCCCCC5', { status: 'voided' });
		expect(refusal(await voidMatch(await signedIn(MANAGER_EMAIL), gone.code)).code).toBe(
			'organizer_trial'
		);
		const email = adminWithTwoFactor();
		vi.setSystemTime(LAST_DAY);
		expect(refusal(await voidMatch(await signedIn(email), gone.code)).code).toBe('conflict');
		vi.setSystemTime(DAY_AFTER);
		expect(refusal(await voidMatch(await signedIn(email), gone.code)).code).toBe(
			'change_window_closed'
		);
	});

	it('is a 404 for a match whose dispute another member settled, when the member played in it', async () => {
		const admin = await signedIn(adminWithTwoFactor());
		await admin.open.POST('/api/v1/matches/{code}/resolve-dispute', {
			params: { path: { code: DISPUTED } },
			body: { outcome: 'confirmed', reason: 'Checked the score sheet.' }
		});
		const api = await signedIn(tamsinAsMember());
		expect((await voidMatch(api, DISPUTED)).response.status).toBe(404);
		const played = leagueMatch('CCCCCCCCCC6', { teamA: [codeOf('tamsin'), codeOf('oren')] });
		expect((await voidMatch(api, played.code)).response.status).toBe(200);
	});

	it('refuses a reason the backend refuses, in its words', async () => {
		const match = leagueMatch('CCCCCCCCCC7');
		const api = await signedIn(adminWithTwoFactor());
		const cases = [
			['', 'blank', 'Give a reason.'],
			[' \n ', 'blank', 'Give a reason.'],
			['Bad\u0007bell', 'invalid', 'The reason has a character not allowed.'],
			['x'.repeat(1001), 'too_long', 'Enter a reason of at most 1000 characters.']
		] as const;
		for (const [reason, code, message] of cases) {
			const answer = await voidMatch(api, match.code, reason);
			expect(answer.response.status).toBe(422);
			expect(issues(answer)).toEqual([{ field: 'body.reason', code, message }]);
		}
		expect((await voidMatch(api, match.code, 'Two lines,\nand a\ttab.')).response.status).toBe(200);
	});

	it('is a 404 for anyone else', async () => {
		const match = leagueMatch('CCCCCCCCCC8');
		for (const email of [TWO_FACTOR_EMAIL, ORGANIZER_EMAIL]) {
			expect((await voidMatch(await signedIn(email), match.code)).response.status).toBe(404);
		}
	});
});
