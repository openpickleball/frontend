/**
 * A change of the public listing with no clear answer (frontend#512): the backend may have made it,
 * so the app reads the membership again before it says that it failed. Made-up organizers and
 * players only.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, createApi, type Api } from '#lib/api/index.js';
import { loadAccountState, session } from '#lib/features/auth/index.js';
import { BRACKENMOOR, CAPTAIN_EMAIL, MOCK_PASSWORD, MOCK_TOTP_CODE } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { setOrganizerListing } from './services.js';

useMockApi();

const MEMBERSHIPS = 'GET /api/v1/organizer/organizers';
const SENT = `PUT /api/v1/organizer/organizers/${BRACKENMOOR}/listing`;
let api: Api;
let calls: string[];
/** Runs once the next answer is in, before the app reads it. */
let afterAnswer: (() => void) | null;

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
		const run = afterAnswer;
		afterAnswer = null;
		run?.();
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
	afterAnswer = null;
	api = browserApi();
	session.reset();
	await signIn(CAPTAIN_EMAIL);
});
afterEach(() => session.reset());

const PUT = `*/api/v1/organizer/organizers/${BRACKENMOOR}/listing`;
const READ = '*/api/v1/organizer/organizers';
const down = () => HttpResponse.json({ code: 'internal', message: 'x' }, { status: 503 });
/** The backend made the change, and its answer got lost. */
const loseTheAnswer = () => {
	afterAnswer = () => {
		throw new TypeError('Failed to fetch');
	};
};

describe('setOrganizerListing with no clear answer', () => {
	it.each([true, false])(
		'is a success when the backend has what was asked (%s)',
		async (listed) => {
			mockStore
				.accountByEmail(CAPTAIN_EMAIL)!
				.organizers!.find((m) => m.organizer === BRACKENMOOR)!.listed = !listed;
			await loadAccountState({ api });
			calls.length = 0;
			loseTheAnswer();
			await setOrganizerListing(BRACKENMOOR, listed, { api });
			expect(calls).toEqual([SENT, MEMBERSHIPS]);
			expect(own(BRACKENMOOR)?.listed).toBe(listed);
		}
	);

	it('throws when the backend did not make it, and the row shows what the read said', async () => {
		server.use(http.put(PUT, down));
		mockStore
			.accountByEmail(CAPTAIN_EMAIL)!
			.organizers!.find((m) => m.organizer === BRACKENMOOR)!.name = 'Brackenmoor Open Play';
		await expect(setOrganizerListing(BRACKENMOOR, true, { api })).rejects.toMatchObject({
			kind: 'server'
		});
		expect(own(BRACKENMOOR)).toMatchObject({ listed: false, name: 'Brackenmoor Open Play' });
	});

	it('throws when the read fails too, and keeps the memberships the app had', async () => {
		server.use(http.put(PUT, down), http.get(READ, down));
		const before = JSON.stringify(session.organizers);
		await expect(setOrganizerListing(BRACKENMOOR, true, { api })).rejects.toMatchObject({
			kind: 'server'
		});
		expect(calls).toContain(MEMBERSHIPS);
		expect(JSON.stringify(session.organizers)).toBe(before);
		expect(session.organizersFailed).toBe(false);
	});
});
