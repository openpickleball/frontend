/**
 * The mock's 30-day limit (frontend#616), through the real client, as backend ADR 0133 answers: a
 * new match is judged by today's UTC day, a CSV row by the day of the upload, and a correction
 * that changes the date by the day the first match of its chain was recorded.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '../api';
import { buildCode } from '../domain/codes';
import {
	DISPUTED,
	LEAGUE,
	adminWithTwoFactor,
	codeOf,
	leagueMatch,
	newMatch,
	signedIn,
	type NewMatch
} from './event-matches-testing';
import { VERIFIED_EMAIL } from './fixtures';
import { useMockApi } from './node';

useMockApi();

beforeEach(() => {
	vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-12T12:00:00Z') });
});
afterEach(() => {
	vi.useRealTimers();
});

const MESSAGE = 'A match must be sent to OPEN within 30 days of the date it was played.';
const TOO_OLD = [422, [{ field: 'body.played_on', code: 'too_old', message: MESSAGE }]];

type Answer = { response: Response; error?: unknown };
const answerOf = ({ response, error }: Answer) => [
	response.status,
	(error as { errors: unknown[] } | undefined)?.errors ?? []
];

describe('a new match', () => {
	const ways = {
		'a player reports': {
			signIn: () => signedIn(VERIFIED_EMAIL),
			send: (api: Api, body: NewMatch) =>
				api.open.POST('/api/v1/matches/', { body: { ...body, separate_from: [] } })
		},
		'an organizer adds': {
			signIn: () => signedIn(adminWithTwoFactor()),
			send: (api: Api, body: NewMatch) =>
				api.open.POST('/api/v1/organizer/events/{code}/matches', {
					params: { path: { code: LEAGUE } },
					body
				})
		}
	};

	it.each(Object.entries(ways))(
		'that %s is taken on day 30 and refused on day 31, to the last second of the UTC day',
		async (_name, { signIn, send }) => {
			const body = newMatch({ played_on: '2026-11-12' });
			vi.setSystemTime(new Date('2026-12-12T23:59:59Z'));
			expect((await send(await signIn(), body)).response.status).toBe(201);
			vi.setSystemTime(new Date('2026-12-13T00:00:00Z'));
			// Too old comes before the duplicate check.
			expect(answerOf(await send(await signIn(), body))).toEqual(TOO_OLD);
		}
	);

	it('outside the Event too gets one issue, for its age', async () => {
		const api = await signedIn(adminWithTwoFactor());
		const body = newMatch({ played_on: '2026-11-01' });
		expect(answerOf(await ways['an organizer adds'].send(api, body))).toEqual(TOO_OLD);
	});
});

describe('a CSV row', () => {
	const HEADER =
		'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5';
	const row = (date: string) =>
		`S,SIDEOUT,,${date},Oren Quill,${codeOf('oren')},,,Kit Ashdown,${codeOf('kit')},,,11,7,,,,,,,,`;

	async function upload(...dates: string[]) {
		const api = await signedIn(adminWithTwoFactor());
		const form = new FormData();
		form.set('file', new Blob([[HEADER, ...dates.map(row)].join('\n')]), 'results.csv');
		const sent = await api.open.POST('/api/v1/organizer/events/{code}/results-files', {
			params: { path: { code: LEAGUE } },
			body: { file: 'results.csv' },
			bodySerializer: () => form
		});
		return {
			read: async () =>
				(
					await api.open.GET('/api/v1/organizer/results-files/{code}', {
						params: { path: { code: sent.data!.code } }
					})
				).data!
		};
	}

	it('is recorded on day 30 and fails on day 31, by its date', async () => {
		const file = await upload('2026-11-12', '2026-11-11');
		await file.read();
		const { rows, recorded, failed } = await file.read();
		expect([recorded, failed]).toEqual([1, 1]);
		expect(rows.map((one) => one.result)).toEqual(['recorded', 'failed']);
		expect(rows[1]).toMatchObject({
			match: null,
			issues: [{ columns: ['date'], code: 'too_old', message: MESSAGE }]
		});
	});

	it('is judged by the day of the upload, not of the read', async () => {
		vi.setSystemTime(new Date('2026-12-12T23:59:59Z'));
		const file = await upload('2026-11-12');
		vi.setSystemTime(new Date('2026-12-13T00:01:00Z'));
		await file.read();
		expect((await file.read()).rows[0].result).toBe('recorded');
	});

	it('uploaded again once it is too old fails, and is not a duplicate', async () => {
		await upload('2026-11-12');
		vi.setSystemTime(new Date('2026-12-13T12:00:00Z'));
		const file = await upload('2026-11-12');
		await file.read();
		expect((await file.read()).rows[0]).toMatchObject({
			result: 'failed',
			issues: [{ code: 'too_old' }]
		});
	});
});

describe('a correction, long after the match', () => {
	beforeEach(() => void vi.setSystemTime(new Date('2027-01-10T12:00:00Z')));

	const ways = {
		// Tamsin against Rosa, recorded on 2026-11-12.
		"a player's": {
			recorded: '2026-11-12',
			oldest: '2026-10-13',
			tooOld: '2026-10-12',
			open: () => ({ email: VERIFIED_EMAIL, code: buildCode('match', '3FTB8ZRMK6P') }),
			send: (api: Api, code: string, played_on: string) =>
				api.open.POST('/api/v1/matches/{code}/correction', {
					params: { path: { code } },
					body: {
						format: 'singles',
						played_on,
						team_a: [codeOf('tamsin')],
						team_b: [codeOf('rosa')],
						games: [{ team_a: 11, team_b: 4 }]
					}
				})
		},
		// Tamsin and Rosa against Oren and Nell, recorded on 2026-11-04.
		'a settle, as a correction': {
			recorded: '2026-11-04',
			oldest: '2026-10-05',
			tooOld: '2026-10-04',
			open: () => ({ email: adminWithTwoFactor(), code: DISPUTED }),
			send: (api: Api, code: string, played_on: string) =>
				api.open.POST('/api/v1/matches/{code}/dispute-correction', {
					params: { path: { code } },
					body: {
						format: 'doubles',
						played_on,
						team_a: [codeOf('tamsin'), codeOf('rosa')],
						team_b: [codeOf('oren'), codeOf('nell')],
						games: [{ team_a: 11, team_b: 4 }],
						reason: 'The score sheet says so.'
					}
				})
		},
		// Recorded on 2026-12-05, so the Event's first day, 2026-11-02, is too old for it.
		"an organizer's": {
			recorded: '2026-12-05',
			oldest: '2026-11-05',
			tooOld: '2026-11-04',
			open: () => ({
				email: adminWithTwoFactor(),
				code: leagueMatch('BBBBBBBBBD1', {
					playedOn: '2026-12-05',
					createdAt: '2026-12-05T18:00:00Z'
				}).code
			}),
			send: (api: Api, code: string, played_on: string) =>
				api.open.POST('/api/v1/organizer/matches/{code}/correction', {
					params: { path: { code } },
					body: { ...newMatch({ played_on }), reason: 'The score sheet says so.' }
				})
		}
	};

	it.each(Object.entries(ways))('%s keeps the date', async (_name, way) => {
		const { email, code } = way.open();
		const answer = await way.send(await signedIn(email), code, way.recorded);
		expect(answer.response.status).toBe(200);
	});

	it.each(Object.entries(ways))(
		'%s takes a new date that was in time when the match was recorded',
		async (_name, way) => {
			const { email, code } = way.open();
			const answer = await way.send(await signedIn(email), code, way.oldest);
			expect(answer.response.status).toBe(200);
		}
	);

	it.each(Object.entries(ways))('%s refuses a new date that was not', async (_name, way) => {
		const { email, code } = way.open();
		expect(answerOf(await way.send(await signedIn(email), code, way.tooOld))).toEqual(TOO_OLD);
	});

	it('of a correction goes by the first match, so a wrong date can be fixed again', async () => {
		const { send, open } = ways["a player's"];
		const { email, code } = open();
		const api = await signedIn(email);
		const moved = await send(api, code, '2027-01-09');
		expect(moved.response.status).toBe(200);
		// Too old by the day the second match was recorded, but not by the first.
		const back = await send(api, moved.data!.code, '2026-10-14');
		expect(back.response.status).toBe(200);
		expect(answerOf(await send(api, back.data!.code, '2026-10-12'))).toEqual(TOO_OLD);
	});
});
