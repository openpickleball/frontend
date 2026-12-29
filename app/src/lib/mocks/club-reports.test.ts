/**
 * The mock of `POST /api/v1/clubs/{code}/reports` (backend `report_club`, its ADR 0171): a signed-in
 * account with a player reports a club once while the report is open, a few times a day. The order of
 * the refusals is the backend's: the limit, the body, the club and the player, then an open report.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api, type OpenComponents } from '../api';
import { CLUB_REPORTS_A_DAY, clubsOf } from './clubs';
import {
	CARETAKER_EMAIL,
	GRANTED_CLUB,
	MOCK_PASSWORD,
	TARNWICK_CLUB,
	UNGRANTED_CLUB,
	VERIFIED_EMAIL
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

type Reason = OpenComponents['schemas']['ClubReportReason'];
const UNKNOWN = 'C-ZZZZ-0000';

async function signedIn(email = VERIFIED_EMAIL): Promise<Api> {
	mockStore.logout();
	const api = cookieJarApi();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	return api;
}

const report = (api: Api, code: string, reason: Reason = 'duplicate') =>
	api.open.POST('/api/v1/clubs/{code}/reports', { params: { path: { code } }, body: { reason } });

describe('POST /api/v1/clubs/{code}/reports', () => {
	it('is a 401 when nobody is signed in', async () => {
		expect((await report(cookieJarApi(), UNGRANTED_CLUB)).response.status).toBe(401);
	});

	it('is a 201 with the report, and stores only what it says', async () => {
		const result = await report(
			await signedIn(),
			UNGRANTED_CLUB.toLowerCase().replaceAll('-', ''),
			'offensive_name'
		);
		expect(result.response.status).toBe(201);
		expect(result.data).toMatchObject({ club: UNGRANTED_CLUB, reason: 'offensive_name' });
		expect(mockStore.state.clubReports).toEqual([
			{
				email: VERIFIED_EMAIL,
				club: UNGRANTED_CLUB,
				reason: 'offensive_name',
				createdAt: result.data?.created_at
			}
		]);
	});

	it('is a 409 for a second report on the same club only', async () => {
		const api = await signedIn();
		await report(api, UNGRANTED_CLUB);
		const again = await report(api, UNGRANTED_CLUB, 'other');
		expect(again.response.status).toBe(409);
		expect(again.error).toMatchObject({
			code: 'report_open',
			message: 'You already have an open report on this club.'
		});
		expect((await report(api, GRANTED_CLUB)).response.status).toBe(201);
	});

	it('is one 404 for an unknown club, one taken down and an account with no player', async () => {
		clubsOf(mockStore).find((club) => club.code === TARNWICK_CLUB)!.takenDown = true;
		const api = await signedIn();
		const unknown = await report(api, UNKNOWN);
		const down = await report(api, TARNWICK_CLUB);
		const noPlayer = await report(await signedIn(CARETAKER_EMAIL), UNGRANTED_CLUB);
		expect([unknown, down, noPlayer].map((r) => r.response.status)).toEqual([404, 404, 404]);
		expect(down.error).toEqual(unknown.error);
		expect(noPlayer.error).toEqual(unknown.error);
	});

	it.each([
		['a reason the schema does not list', { reason: 'spam' }],
		['no reason', {}],
		['free text, because the schema takes no other field', { reason: 'other', note: 'x' }]
	])('is a 422 for %s, before the club is looked up', async (_name, body) => {
		const api = await signedIn();
		const result = await api.open.POST('/api/v1/clubs/{code}/reports', {
			params: { path: { code: UNKNOWN } },
			body: body as { reason: Reason }
		});
		expect(result.response.status).toBe(422);
	});

	it(`is a 429 after ${CLUB_REPORTS_A_DAY} requests, before the body is read`, async () => {
		const api = await signedIn();
		for (let i = 0; i < CLUB_REPORTS_A_DAY; i++) await report(api, UNKNOWN);
		const result = await report(api, UNKNOWN, 'spam' as Reason);
		expect(result.response.status).toBe(429);
		expect(result.response.headers.get('Retry-After')).toBe('86400');
	});
});
