/**
 * One membership, read again right before an admin is asked about it (frontend#512). Made-up
 * organizers and players only.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import { loadAccountState, session } from '#lib/features/auth/index.js';
import { BRACKENMOOR, CAPTAIN_EMAIL, MOCK_PASSWORD, MOCK_TOTP_CODE } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { freshMembership } from './services.js';

useMockApi();

const MEMBERSHIPS = 'GET /api/v1/organizer/organizers';
let api: Api;
let calls: string[];

function browserApi(): Api {
	const jar = new Map<string, string>();
	const withJar: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		calls.push(`${request.method} ${new URL(request.url).pathname}`);
		const response = await fetch(request);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return createApi({ baseUrl: 'http://localhost', fetch: withJar, getCookies });
}

async function signIn(email: string) {
	mockStore.logout();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	if (login.response.status === 401) {
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
	}
	session.apply({ status: 'signed_in', email });
	await loadAccountState({ api });
	calls.length = 0;
}

const own = (code: string) => session.organizers?.find((m) => m.organizer === code);

beforeEach(async () => {
	calls = [];
	api = browserApi();
	session.reset();
	await signIn(CAPTAIN_EMAIL);
});
afterEach(() => session.reset());

const READ = '*/api/v1/organizer/organizers';

it('gives the membership as it is now, and the app shows it', async () => {
	for (const account of mockStore.state.accounts) {
		const held = account.organizers?.find((m) => m.organizer === BRACKENMOOR);
		if (held) held.listed = true;
	}
	const now = await freshMembership(BRACKENMOOR, { api });
	expect(now).toMatchObject({ organizer: BRACKENMOOR, listed: true });
	expect(calls).toEqual([MEMBERSHIPS]);
	expect(own(BRACKENMOOR)?.listed).toBe(true);
});

it('is null for a membership that is gone, and reads the account state again', async () => {
	mockStore.removeMembership(CAPTAIN_EMAIL, BRACKENMOOR);
	expect(await freshMembership(BRACKENMOOR, { api })).toBeNull();
	expect(own(BRACKENMOOR)).toBeUndefined();
	expect(session.organizers).toHaveLength(1);
});

it('throws when the read fails, and the organizer area stays', async () => {
	server.use(http.get(READ, () => HttpResponse.json({ message: 'x' }, { status: 503 })));
	await expect(freshMembership(BRACKENMOOR, { api })).rejects.toMatchObject({ kind: 'server' });
	expect(session.organizers).toHaveLength(2);
	expect(session.organizersFailed).toBe(false);
});
