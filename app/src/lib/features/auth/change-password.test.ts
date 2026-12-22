/**
 * `changePassword` against the API mock (plan `change-password`, criteria 5, 7 and 9): what it
 * sends, and how each answer comes back.
 */
import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { isAppError, type Api, type AppError } from '#lib/api/index.js';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { BREACHED_PASSWORDS } from '#lib/mocks/store.js';
import { session } from './session.svelte';
import { changePassword, login, logout, resetBootstrap } from './services';

useMockApi();

const CHANGE_URL = '*/_allauth/browser/v1/account/password/change';
const NEW_PASSWORD = 'a-fresh-mock-pass-42';

let api: Api;

beforeEach(async () => {
	resetBootstrap();
	session.reset();
	api = cookieJarApi();
	await login({ email: VERIFIED_EMAIL, password: MOCK_PASSWORD }, { api });
});

async function failure(call: Promise<unknown>): Promise<AppError> {
	try {
		await call;
	} catch (cause) {
		if (isAppError(cause)) return cause;
		throw cause;
	}
	throw new Error('Expected the call to fail.');
}

describe('changePassword', () => {
	it('sends only the two passwords', async () => {
		let body: unknown;
		server.events.on('request:start', async ({ request }) => {
			if (request.url.endsWith('/account/password/change')) body = await request.clone().json();
		});
		try {
			await changePassword(MOCK_PASSWORD, NEW_PASSWORD, { api });
		} finally {
			server.events.removeAllListeners('request:start');
		}
		expect(body).toStrictEqual({ current_password: MOCK_PASSWORD, new_password: NEW_PASSWORD });
	});

	it('leaves the current password out for a first one, and then knows the account has one', async () => {
		let body: unknown;
		server.use(
			http.post(CHANGE_URL, async ({ request }) => {
				body = await request.json();
				return HttpResponse.json({ status: 200 });
			})
		);
		session.passwordless = true;
		await changePassword(null, NEW_PASSWORD, { api });
		expect(body).toStrictEqual({ new_password: NEW_PASSWORD });
		expect(session.passwordless).toBe(false);
	});

	it('changes the password and keeps this device signed in', async () => {
		await expect(changePassword(MOCK_PASSWORD, NEW_PASSWORD, { api })).resolves.toBeUndefined();
		expect(session.isSignedIn).toBe(true);
		await logout({ api });
		await expect(
			login({ email: VERIFIED_EMAIL, password: NEW_PASSWORD }, { api })
		).resolves.toMatchObject({ status: 'signed_in' });
	});

	it('puts a wrong current password on current_password', async () => {
		const error = await failure(changePassword('not-the-password', NEW_PASSWORD, { api }));
		expect(error.status).toBe(400);
		expect(error.fields.current_password).toEqual(['Please type your current password.']);
	});

	it('puts a breached new password on new_password with its code', async () => {
		const error = await failure(changePassword(MOCK_PASSWORD, BREACHED_PASSWORDS[0], { api }));
		expect(error.fieldCodes?.new_password).toContain('password_breached');
	});

	it('is a 401 once this session has ended', async () => {
		await logout({ api });
		const error = await failure(changePassword(MOCK_PASSWORD, NEW_PASSWORD, { api }));
		expect(error.status).toBe(401);
	});

	it('is throttled on a 429', async () => {
		server.use(http.post(CHANGE_URL, () => HttpResponse.json({ status: 429 }, { status: 429 })));
		const error = await failure(changePassword(MOCK_PASSWORD, NEW_PASSWORD, { api }));
		expect(error.kind).toBe('throttled');
	});

	it('is a network error when there is no answer', async () => {
		server.use(http.post(CHANGE_URL, () => HttpResponse.error()));
		const error = await failure(changePassword(MOCK_PASSWORD, NEW_PASSWORD, { api }));
		expect(error.kind).toBe('network');
	});

	it('fails on an answer that is neither 200 nor an error', async () => {
		server.use(http.post(CHANGE_URL, () => HttpResponse.json({ status: 500 }, { status: 500 })));
		const error = await failure(changePassword(MOCK_PASSWORD, NEW_PASSWORD, { api }));
		expect(error.kind).toBe('server');
	});
});
