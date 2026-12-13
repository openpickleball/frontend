/**
 * The mock of the Log in with OPEN consent calls (backend ADR 0115): a request belongs to one
 * account, lives 10 minutes and is answered once. Made-up platforms only.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { allauthParams, type Api } from '../api';
import {
	AGREEMENTS_BOTH_EMAIL,
	LARKSPUR,
	LINK_HANDLES,
	MFA_REQUIRED_EMAIL,
	MOCK_PASSWORD,
	NO_BIRTH_DATE_PLAYER,
	ORGANIZER_EMAIL,
	VERIFIED_EMAIL
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();
afterEach(() => vi.useRealTimers());

async function signIn(api: Api, email: string): Promise<Api> {
	// The mock has one session at a time, as one browser does: sign the last account out first.
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	return api;
}
const signedIn = (email = VERIFIED_EMAIL) => signIn(cookieJarApi(), email);

const params = (handle: string) => ({ params: { path: { handle } } });
const read = (api: Api, handle: string) =>
	api.open.GET('/api/v1/me/link-requests/{handle}', params(handle));
const approve = (api: Api, handle: string) =>
	api.open.POST('/api/v1/me/link-requests/{handle}/approve', params(handle));
const deny = (api: Api, handle: string) =>
	api.open.POST('/api/v1/me/link-requests/{handle}/deny', params(handle));

describe('the fixtures', () => {
	it('have handles in the shape of the backend, 43 characters that are safe in a URL', () => {
		for (const handle of Object.values(LINK_HANDLES)) expect(handle).toMatch(/^[A-Za-z0-9_-]{43}$/);
		expect(new Set(Object.values(LINK_HANDLES)).size).toBe(Object.keys(LINK_HANDLES).length);
	});
});

describe('GET /api/v1/me/link-requests/{handle}', () => {
	it('is a 401 when nobody is signed in', async () => {
		expect((await read(cookieJarApi(), LINK_HANDLES.platform)).response.status).toBe(401);
	});

	it('names a platform, with no organizer', async () => {
		const result = await read(await signedIn(), LINK_HANDLES.platform);
		expect(result.data).toEqual({
			application: 'Paddle Planner',
			owner: { kind: 'platform', organizer: null, name: null },
			scopes: [
				{
					scope: 'profile:read',
					description: 'See your OPEN player ID and the link to your OPEN profile.'
				},
				{
					scope: 'ratings:read',
					description: 'See OPEN ratings, yours included, as any partner can.'
				}
			],
			expires_at: expect.any(String)
		});
	});

	it('names the organizer that runs the application, with its OPEN Code', async () => {
		const result = await read(await signedIn(), LINK_HANDLES.organizer);
		expect(result.data?.owner).toEqual({
			kind: 'organizer',
			organizer: LARKSPUR,
			name: 'Larkspur Paddle League'
		});
	});

	it('has a request with the longest names, for narrow screens', async () => {
		const result = await read(await signedIn(), LINK_HANDLES.longNames);
		expect(result.data?.application.length).toBeGreaterThanOrEqual(100);
		expect(result.data?.owner.name?.length).toBe(200);
	});

	it('is the same 404 for an unknown, an ended and a used request', async () => {
		const api = await signedIn();
		await read(api, LINK_HANDLES.platform);
		await deny(api, LINK_HANDLES.platform);
		for (const handle of ['x'.repeat(43), LINK_HANDLES.ended, LINK_HANDLES.platform]) {
			const result = await read(api, handle);
			expect(result.response.status, handle).toBe(404);
			expect(result.error).toMatchObject({ code: 'not_found' });
		}
	});

	it('is a 404 for another account than the first one to open it', async () => {
		await read(await signedIn(), LINK_HANDLES.platform);
		const other = await signedIn(ORGANIZER_EMAIL);
		for (const call of [read, approve, deny]) {
			expect((await call(other, LINK_HANDLES.platform)).response.status).toBe(404);
		}
	});

	it('ends after 10 minutes', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		const api = await signedIn();
		await read(api, LINK_HANDLES.platform);
		vi.setSystemTime(Date.now() + 599_000);
		expect((await read(api, LINK_HANDLES.platform)).response.status).toBe(200);
		vi.setSystemTime(Date.now() + 2_000);
		expect((await approve(api, LINK_HANDLES.platform)).response.status).toBe(404);
	});

	it('is a 403 for an account that has something to do first', async () => {
		const held = await read(await signedIn(AGREEMENTS_BOTH_EMAIL), LINK_HANDLES.platform);
		expect(held.error).toMatchObject({ code: 'agreements_required' });
		const noTwoFactor = await read(await signedIn(MFA_REQUIRED_EMAIL), LINK_HANDLES.platform);
		expect(noTwoFactor.error).toMatchObject({ code: 'mfa_required' });
	});
});

describe('POST approve and deny', () => {
	it('allow once: the address has a code and the state, and the next answer is a 404', async () => {
		const api = await signedIn();
		await read(api, LINK_HANDLES.platform);
		const first = await approve(api, LINK_HANDLES.platform);
		const to = new URL(first.data?.redirect_to ?? '');
		expect(to.origin).toBe('https://planner.example');
		expect([...to.searchParams.keys()]).toEqual(['code', 'state', 'iss']);
		expect((await approve(api, LINK_HANDLES.platform)).response.status).toBe(404);
		expect((await deny(api, LINK_HANDLES.platform)).response.status).toBe(404);
	});

	it('turn down once, with access_denied and no code', async () => {
		const api = await signedIn();
		await read(api, LINK_HANDLES.platform);
		const to = new URL((await deny(api, LINK_HANDLES.platform)).data?.redirect_to ?? '');
		expect([...to.searchParams.keys()]).toEqual(['error', 'state', 'iss']);
		expect(to.searchParams.get('error')).toBe('access_denied');
		expect((await deny(api, LINK_HANDLES.platform)).response.status).toBe(404);
	});

	it.each([
		[
			'a profile that cannot be shared',
			NO_BIRTH_DATE_PLAYER.accountEmail,
			'This OPEN player profile cannot be linked to a partner app.'
		],
		[
			'an account with no player',
			ORGANIZER_EMAIL,
			'Create your OPEN player profile before you link an account to a partner app.'
		]
	])('refuse %s, and can still be turned down', async (_, email, message) => {
		const api = await signedIn(email);
		await read(api, LINK_HANDLES.platform);
		for (let i = 0; i < 2; i++) {
			const refused = await approve(api, LINK_HANDLES.platform);
			expect(refused.response.status).toBe(403);
			expect(refused.error).toMatchObject({ code: 'link_not_allowed', message });
		}
		expect((await deny(api, LINK_HANDLES.platform)).response.status).toBe(200);
	});

	it('keep a used request used after the page reloads', async () => {
		const api = await signedIn();
		await read(api, LINK_HANDLES.platform);
		await approve(api, LINK_HANDLES.platform);
		expect(mockStore.restore(mockStore.snapshot())).toBe(true);
		expect((await read(api, LINK_HANDLES.platform)).response.status).toBe(404);
	});
});
