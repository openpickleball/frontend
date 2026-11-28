import { HttpResponse, http } from 'msw';
import { describe, expect, it } from 'vitest';
import { allauthParams, isAppError, reauthFlowsOf, type Api } from '#lib/api/index.js';
import { MOCK_PASSWORD, OTHER_SESSIONS, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { approximateTime, endSessions, listSessions } from './sessions';

useMockApi();

const SESSIONS_URL = '*/_allauth/browser/v1/auth/sessions';
const others = OTHER_SESSIONS.filter((s) => s.email === VERIFIED_EMAIL);

async function signedIn(): Promise<Api> {
	const api = cookieJarApi();
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email: VERIFIED_EMAIL, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
	return api;
}

async function rejection(call: Promise<unknown>): Promise<unknown> {
	try {
		await call;
	} catch (error) {
		return error;
	}
	throw new Error('Expected the call to fail.');
}

describe('listSessions', () => {
	it('lists this session first, then the others newest first, with the device named', async () => {
		const list = await listSessions({ api: await signedIn() });
		expect(list[0].current).toBe(true);
		expect(list.slice(1).map((s) => s.id)).toEqual(
			[...others].sort((a, b) => a.ageSeconds - b.ageSeconds).map((s) => s.id)
		);
		const firefox = list.find((s) => s.id === others[1].id);
		expect(firefox).toMatchObject({
			current: false,
			device: 'Firefox on Windows',
			ip: others[1].ip,
			lastSeenAt: null
		});
		expect(firefox?.signedInAt).toBeInstanceOf(Date);
	});

	it('puts this session first whatever order the backend sends', async () => {
		const row = { user_agent: '', ip: '192.0.2.1', last_seen_at: null };
		server.use(
			http.get(SESSIONS_URL, () =>
				HttpResponse.json({
					status: 200,
					data: [
						{ ...row, id: 'old', created_at: 1_700_000_000, is_current: false },
						{ ...row, id: 'here', created_at: 1_600_000_000, is_current: true },
						{ ...row, id: 'new', created_at: 1_700_100_000, is_current: false }
					]
				})
			)
		);
		const list = await listSessions({ api: cookieJarApi() });
		expect(list.map((s) => s.id)).toEqual(['here', 'new', 'old']);
	});

	it('keeps ids as strings and reads last_seen_at when it is sent', async () => {
		server.use(
			http.get(SESSIONS_URL, () =>
				HttpResponse.json({
					status: 200,
					data: [
						{
							id: '0012',
							user_agent: '',
							ip: '192.0.2.1',
							created_at: 1_700_000_000,
							last_seen_at: 1_700_003_600,
							is_current: true
						}
					]
				})
			)
		);
		const [only] = await listSessions({ api: cookieJarApi() });
		expect(only.id).toBe('0012');
		expect(only.device).toBeNull();
		expect(only.lastSeenAt?.getTime()).toBe(1_700_003_600_000);
	});

	it('throws an AppError when signed out', async () => {
		const error = await rejection(listSessions({ api: cookieJarApi() }));
		expect(isAppError(error) && error.status).toBe(401);
	});

	it('throws a server AppError for an answer of another shape', async () => {
		server.use(http.get(SESSIONS_URL, () => HttpResponse.json({ status: 200, data: {} })));
		const error = await rejection(listSessions({ api: cookieJarApi() }));
		expect(isAppError(error) && error.kind).toBe('server');
	});

	it('throws a server AppError for a row with no usable time or id', async () => {
		const row = { id: 'a', user_agent: '', ip: '192.0.2.1', created_at: 1, is_current: true };
		for (const bad of [
			{ ...row, created_at: 'soon' },
			{ ...row, created_at: undefined },
			{ ...row, id: undefined },
			{ ...row, last_seen_at: 'later' }
		]) {
			server.use(http.get(SESSIONS_URL, () => HttpResponse.json({ status: 200, data: [bad] })));
			const error = await rejection(listSessions({ api: cookieJarApi() }));
			expect(isAppError(error) && error.kind, JSON.stringify(bad)).toBe('server');
		}
	});
});

describe('endSessions', () => {
	it('sends the ids as strings and resolves to the sessions left', async () => {
		let sent: unknown;
		server.events.on('request:start', async ({ request }) => {
			if (request.method === 'DELETE' && request.url.endsWith('/auth/sessions')) {
				sent = await request.clone().json();
			}
		});
		const api = await signedIn();
		const left = await endSessions([others[0].id], { api });
		server.events.removeAllListeners();
		expect(sent).toEqual({ sessions: [others[0].id] });
		expect(left.map((s) => s.id)).not.toContain(others[0].id);
		expect(left.some((s) => s.current)).toBe(true);
	});

	it('throws a validation AppError when an id is no longer in the list', async () => {
		const error = await rejection(endSessions(['gone'], { api: await signedIn() }));
		expect(isAppError(error) && error.kind).toBe('validation');
	});

	it('throws an AppError the reauthentication prompt reads when the backend asks', async () => {
		server.use(
			http.delete(SESSIONS_URL, () =>
				HttpResponse.json(
					{
						status: 401,
						data: { flows: [{ id: 'reauthenticate' }] },
						meta: { is_authenticated: true }
					},
					{ status: 401 }
				)
			)
		);
		const error = await rejection(endSessions([others[0].id], { api: await signedIn() }));
		expect(isAppError(error) && reauthFlowsOf(error)).toEqual(['password']);
	});

	it('throws a throttled AppError on a 429', async () => {
		server.use(
			http.delete(SESSIONS_URL, () => HttpResponse.json({ status: 429 }, { status: 429 }))
		);
		const error = await rejection(endSessions([others[0].id], { api: await signedIn() }));
		expect(isAppError(error) && error.kind).toBe('throttled');
	});
});

describe('approximateTime', () => {
	const now = new Date('2026-11-28T12:00:00Z');
	const ago = (seconds: number) => new Date(now.getTime() - seconds * 1000);

	it('says roughly how long ago, in the largest whole unit', () => {
		expect(approximateTime(ago(10), now, 'en')).toBe('just now');
		expect(approximateTime(ago(5 * 60), now, 'en')).toBe('5 minutes ago');
		expect(approximateTime(ago(3600), now, 'en')).toBe('1 hour ago');
		expect(approximateTime(ago(5 * 3600), now, 'en')).toBe('5 hours ago');
		expect(approximateTime(ago(30 * 3600), now, 'en')).toBe('yesterday');
		expect(approximateTime(ago(3 * 24 * 3600), now, 'en')).toBe('3 days ago');
		expect(approximateTime(ago(10 * 24 * 3600), now, 'en')).toBe('last week');
		expect(approximateTime(ago(40 * 24 * 3600), now, 'en')).toBe('last month');
	});

	it('words the time in English, as the rest of the page is, whatever the browser language', () => {
		expect(approximateTime(ago(3 * 24 * 3600), now)).toBe('3 days ago');
	});

	it('says just now for a time a little ahead', () => {
		expect(approximateTime(ago(-30), now, 'en')).toBe('just now');
	});
});
