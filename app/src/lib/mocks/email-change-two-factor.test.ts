/**
 * The mock's `account/email` for an account with two-factor, through the real client, as the
 * backend at v0.1.2 answers (ADR 0105, `lift_add_email_block`, allauth 65.22.1): the rate limit,
 * then the address (400), then a 401 that lists every way the account has, until the latest recent
 * reauthentication is a two-factor one. Cancelling takes any recent one. Made-up addresses only.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import {
	MOCK_PASSWORD,
	MOCK_RECOVERY_CODES,
	MOCK_TOTP_CODE,
	TWO_FACTOR_EMAIL,
	VERIFIED_EMAIL
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const NEW = 'new.address@example.net';
const EMAIL = '/_allauth/{client}/v1/account/email' as const;
const params = allauthParams;

let api: Api;

const add = (email = NEW) => api.allauth.POST(EMAIL, { params, body: { email } });
const remove = (email = NEW) => api.allauth.DELETE(EMAIL, { params, body: { email } });

async function login(email: string) {
	await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params });
	return api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params,
		body: { email, password: MOCK_PASSWORD }
	});
}

async function confirmPassword() {
	const { response } = await api.allauth.POST('/_allauth/{client}/v1/auth/reauthenticate', {
		params,
		body: { password: MOCK_PASSWORD }
	});
	expect(response.status).toBe(200);
}

async function confirmCode(code: string = MOCK_TOTP_CODE) {
	const { response } = await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/reauthenticate', {
		params,
		body: { code }
	});
	return response.status;
}

/** The 401 that asks for a reauthentication, with both ways listed, and nothing changed. */
function expectAsked(result: Awaited<ReturnType<typeof add>>) {
	expect(result.response.status).toBe(401);
	expect(result.error).toMatchObject({
		data: {
			flows: [
				{ id: 'reauthenticate' },
				{
					id: 'mfa_reauthenticate',
					types: expect.arrayContaining(['totp', 'recovery_codes'])
				}
			]
		},
		meta: { is_authenticated: true }
	});
	expect(mockStore.accountByEmail(TWO_FACTOR_EMAIL)?.pendingEmail).toBeUndefined();
	expect(mockStore.state.outbox.filter((m) => m.to === NEW)).toEqual([]);
}

const firstError = (result: { error?: unknown }) =>
	(result.error as { errors: { code: string; param?: string; message: string }[] }).errors[0];

beforeEach(async () => {
	api = cookieJarApi();
	await login(TWO_FACTOR_EMAIL);
	const { response } = await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/authenticate', {
		params,
		body: { code: MOCK_TOTP_CODE }
	});
	expect(response.status).toBe(200);
});

describe('adding an address with two-factor on', () => {
	it('asks for a reauthentication after a login with a code, and lists every way', async () => {
		expectAsked(await add());
	});

	it('takes a code from the app', async () => {
		expect(await confirmCode()).toBe(200);
		expect((await add()).response.status).toBe(200);
		expect(mockStore.accountByEmail(TWO_FACTOR_EMAIL)?.pendingEmail).toBe(NEW);
		expect(mockStore.state.outbox.filter((m) => m.to === NEW)).toHaveLength(1);
	});

	it('takes a recovery code', async () => {
		expect(await confirmCode(MOCK_RECOVERY_CODES[0])).toBe(200);
		expect((await add()).response.status).toBe(200);
	});

	it('takes a passkey', async () => {
		const account = mockStore.accountByEmail(TWO_FACTOR_EMAIL);
		if (!account) throw new Error('no account');
		mockStore.addPasskey(account, 'Made-up phone', 'made-up-credential');
		expect(mockStore.reauthenticateWithPasskey('made-up-credential')).toBe(true);
		expect((await add()).response.status).toBe(200);
	});

	it('asks again after a wrong code', async () => {
		expect(await confirmCode('000000')).toBe(400);
		expectAsked(await add());
	});

	it('asks again after the password alone', async () => {
		await confirmPassword();
		expectAsked(await add());
	});

	it('asks again after the password confirmed after a code: the latest one counts', async () => {
		await confirmCode();
		await confirmPassword();
		expectAsked(await add());
	});

	it('takes a code confirmed after the password', async () => {
		await confirmPassword();
		await confirmCode();
		expect((await add()).response.status).toBe(200);
	});

	it('asks again once the code is too old', async () => {
		await confirmCode();
		mockStore.ageSteps();
		expectAsked(await add());
	});

	it('checks the address before it asks', async () => {
		const bad = await add('not an address');
		expect(bad.response.status).toBe(400);
		const own = await add(TWO_FACTOR_EMAIL);
		expect(own.response.status).toBe(400);
		expect(firstError(own)).toMatchObject({ code: 'duplicate_email', param: 'email' });
	});

	it('counts the calls it refuses, and answers 429 before it asks', async () => {
		for (let i = 0; i < 10; i++) expect((await add()).response.status).toBe(401);
		expect((await add()).response.status).toBe(429);
	});
});

describe('asking again for the pending address', () => {
	it.each([NEW, NEW.toUpperCase()])('answers duplicate_email for %s', async (again) => {
		await confirmCode();
		await add();
		const second = await add(again);
		expect(second.response.status).toBe(400);
		expect(firstError(second)).toMatchObject({ code: 'duplicate_email', param: 'email' });
		expect(mockStore.accountByEmail(TWO_FACTOR_EMAIL)?.pendingEmail).toBe(NEW);
		expect(mockStore.state.outbox.filter((m) => m.to === NEW)).toHaveLength(1);
	});

	it('answers it before it asks for a reauthentication', async () => {
		await confirmCode();
		await add();
		mockStore.ageSteps();
		expect((await add()).response.status).toBe(400);
	});
});

describe('cancelling the change', () => {
	it('takes the password, also with two-factor on', async () => {
		await confirmCode();
		await add();
		mockStore.ageSteps();
		expect((await remove()).response.status).toBe(401);
		await confirmPassword();
		expect((await remove()).response.status).toBe(200);
		expect(mockStore.accountByEmail(TWO_FACTOR_EMAIL)?.pendingEmail).toBeUndefined();
	});

	it('answers unknown_email for an address that is not on the account', async () => {
		const result = await remove('someone.else@example.net');
		expect(result.response.status).toBe(400);
		expect(firstError(result)).toEqual({
			code: 'unknown_email',
			param: 'email',
			message: 'Unknown email address.'
		});
	});

	it('answers unknown_email, not whose it is, for the address of another account', async () => {
		expect(firstError(await remove(VERIFIED_EMAIL))).toMatchObject({ code: 'unknown_email' });
	});

	it('answers cannot_remove_primary_email for the login address', async () => {
		expect(firstError(await remove(TWO_FACTOR_EMAIL))).toEqual({
			code: 'cannot_remove_primary_email',
			param: 'email',
			message: 'You cannot remove your primary email address.'
		});
	});
});
