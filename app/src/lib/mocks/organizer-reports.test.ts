/**
 * The mock of `POST /api/v1/organizers/{code}/reports` (plan `report-organizer`, criterion 8):
 * a signed-in account with a player reports a verified organizer once while the report is open,
 * a few times a day, and the store keeps only the organizer, the reason and the time.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api, type OpenComponents } from '../api';
import { LARKSPUR, MOCK_PASSWORD, ORGANIZER_EMAIL, THISTLE_BAY, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { ORGANIZER_REPORTS_A_DAY, mockStore } from './store';

useMockApi();

type Reason = OpenComponents['schemas']['OrganizerReportReason'];

async function login(api: Api, email: string): Promise<void> {
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
}

async function signedIn(email = VERIFIED_EMAIL): Promise<Api> {
	const api = cookieJarApi();
	await login(api, email);
	return api;
}

const report = (api: Api, code: string, reason: Reason = 'ignores_disputes') =>
	api.open.POST('/api/v1/organizers/{code}/reports', {
		params: { path: { code } },
		body: { reason }
	});

describe('POST /api/v1/organizers/{code}/reports', () => {
	it('is a 401 when nobody is signed in', async () => {
		const result = await report(cookieJarApi(), LARKSPUR);
		expect(result.response.status).toBe(401);
	});

	it('is a 201 with the report for a verified organizer, and stores only what it says', async () => {
		const api = await signedIn();
		const result = await report(api, LARKSPUR, 'wrong_results');
		expect(result.response.status).toBe(201);
		expect(result.data).toMatchObject({ organizer: LARKSPUR, reason: 'wrong_results' });
		expect(Number.isNaN(Date.parse(result.data?.created_at ?? ''))).toBe(false);
		expect(mockStore.state.organizerReports).toEqual([
			{
				email: VERIFIED_EMAIL,
				organizer: LARKSPUR,
				reason: 'wrong_results',
				createdAt: result.data?.created_at
			}
		]);
	});

	it('takes the code in any case and without hyphens', async () => {
		const api = await signedIn();
		const result = await report(api, LARKSPUR.toLowerCase().replaceAll('-', ''));
		expect(result.response.status).toBe(201);
		expect(result.data?.organizer).toBe(LARKSPUR);
	});

	it('is a 409 when the account already reported that organizer', async () => {
		const api = await signedIn();
		expect((await report(api, LARKSPUR)).response.status).toBe(201);
		const again = await report(api, LARKSPUR, 'other');
		expect(again.response.status).toBe(409);
		expect(again.error).toMatchObject({ code: 'conflict' });
		expect(mockStore.state.organizerReports).toHaveLength(1);
	});

	it("does not count another account's report", async () => {
		const first = await signedIn();
		expect((await report(first, LARKSPUR)).response.status).toBe(201);
		const second = await signedIn('oren@example.com');
		expect((await report(second, LARKSPUR)).response.status).toBe(201);
		expect(mockStore.state.organizerReports).toHaveLength(2);
	});

	it.each([
		['an organizer that is not verified', THISTLE_BAY],
		['an unknown code', 'G-0000-0000']
	])('is a 404 for %s', async (_name, code) => {
		const api = await signedIn();
		const result = await report(api, code);
		expect(result.response.status).toBe(404);
		expect(mockStore.state.organizerReports ?? []).toEqual([]);
	});

	it('is a 404 for an account with no player', async () => {
		// The organizer's own admin account has no player.
		const api = await signedIn(ORGANIZER_EMAIL);
		expect((await report(api, LARKSPUR)).response.status).toBe(404);
	});

	it('is a 422 for a reason the schema does not list', async () => {
		const api = await signedIn();
		const result = await report(api, LARKSPUR, 'spam' as Reason);
		expect(result.response.status).toBe(422);
		expect(result.error).toMatchObject({
			code: 'validation_error',
			errors: [expect.objectContaining({ field: 'body.reason', code: 'invalid_choice' })]
		});
	});

	it(`is a 429 with Retry-After after ${ORGANIZER_REPORTS_A_DAY} reports from the account`, async () => {
		const api = await signedIn();
		expect((await report(api, LARKSPUR)).response.status).toBe(201);
		for (let i = 1; i < ORGANIZER_REPORTS_A_DAY; i++) {
			expect((await report(api, LARKSPUR)).response.status).toBe(409);
		}
		const result = await report(api, LARKSPUR);
		expect(result.response.status).toBe(429);
		expect(result.error).toMatchObject({ code: 'throttled' });
		expect(Number(result.response.headers.get('Retry-After'))).toBeGreaterThan(0);
	});
});
