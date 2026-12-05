/**
 * The mock of the agreements hold (backend ADR 0082, `config/auth.py`, `apps/accounts/api.py`):
 * a held account gets 403 `agreements_required` on every OPEN API operation but six, after the
 * CSRF check and after `mfa_required`. `get_agreements` and `accept_agreements` read and clear it.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import {
	AGREEMENTS_BOTH_EMAIL,
	AGREEMENTS_PRIVACY_EMAIL,
	MFA_REQUIRED_EMAIL,
	MOCK_PASSWORD,
	VERIFIED_EMAIL
} from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const HELD = {
	code: 'agreements_required',
	message: 'Accept the current Terms of Service and Privacy Policy to continue.',
	errors: []
};

async function signedIn(email: string): Promise<Api> {
	const api = cookieJarApi();
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
	return api;
}

describe('the agreements hold', () => {
	it('refuses a held account on an ordinary operation', async () => {
		const api = await signedIn(AGREEMENTS_BOTH_EMAIL);
		const result = await api.open.GET('/api/v1/me/matches');
		expect(result.response.status).toBe(403);
		expect(result.error).toEqual(HELD);
	});

	it('lets an account that accepted the current versions through', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		const result = await api.open.GET('/api/v1/me/matches');
		expect(result.response.status).toBe(200);
	});

	it('keeps the six exempt operations working while held', async () => {
		const api = await signedIn(AGREEMENTS_BOTH_EMAIL);
		expect((await api.open.GET('/api/v1/accounts/me')).response.status).toBe(200);
		expect((await api.open.GET('/api/v1/accounts/me/agreements')).response.status).toBe(200);
		// The export needs a recent reauthentication, not the agreements.
		const exported = await api.open.POST('/api/v1/me/export');
		expect(exported.error).not.toMatchObject({ code: 'agreements_required' });
		const downloaded = await api.open.POST('/api/v1/me/export/download', {
			body: { key: 'no-such-key' },
			parseAs: 'text'
		});
		expect(downloaded.response.status).toBe(404);
		const deleted = await api.open.DELETE('/api/v1/accounts/me');
		expect(deleted.error).not.toMatchObject({ code: 'agreements_required' });
	});

	it('checks CSRF first on an unsafe request', async () => {
		mockStore.login(AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD);
		const response = await fetch('http://localhost/api/v1/matches/', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: '{}'
		});
		expect(response.status).toBe(403);
		expect(await response.json()).toMatchObject({
			code: 'forbidden',
			message: 'CSRF check Failed'
		});
	});

	it('answers mfa_required before agreements_required', async () => {
		mockStore.login(MFA_REQUIRED_EMAIL, MOCK_PASSWORD);
		mockStore.moveAgreementVersion('terms_of_service');
		const response = await fetch('http://localhost/api/v1/me/matches');
		expect(await response.json()).toMatchObject({ code: 'mfa_required' });
	});
});

describe('GET /api/v1/accounts/me/agreements', () => {
	it('is a 401 when nobody is signed in', async () => {
		const result = await cookieJarApi().open.GET('/api/v1/accounts/me/agreements');
		expect(result.response.status).toBe(401);
	});

	it('lists both as pending for an account that accepted older versions of both', async () => {
		const api = await signedIn(AGREEMENTS_BOTH_EMAIL);
		const { data } = await api.open.GET('/api/v1/accounts/me/agreements');
		expect(data).toEqual({
			agreements: [
				{ agreement: 'terms_of_service', current_version: 3, accepted_version: 2, pending: true },
				{ agreement: 'privacy_policy', current_version: 8, accepted_version: 7, pending: true }
			]
		});
	});

	it('lists only the Privacy Policy as pending when the Terms are current', async () => {
		const api = await signedIn(AGREEMENTS_PRIVACY_EMAIL);
		const { data } = await api.open.GET('/api/v1/accounts/me/agreements');
		expect(data?.agreements.map((a) => [a.agreement, a.pending])).toEqual([
			['terms_of_service', false],
			['privacy_policy', true]
		]);
	});

	it('lists nothing pending for an ordinary account', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		const { data } = await api.open.GET('/api/v1/accounts/me/agreements');
		expect(data?.agreements.every((a) => !a.pending)).toBe(true);
		expect(data?.agreements.map((a) => a.accepted_version)).toEqual([3, 8]);
	});
});

describe('POST /api/v1/accounts/me/agreements', () => {
	it('records both and lifts the hold', async () => {
		const api = await signedIn(AGREEMENTS_BOTH_EMAIL);
		const result = await api.open.POST('/api/v1/accounts/me/agreements', {
			body: { accepted_terms: true, accepted_privacy: true }
		});
		expect(result.response.status).toBe(200);
		expect(result.data?.agreements.every((a) => !a.pending)).toBe(true);
		expect((await api.open.GET('/api/v1/me/matches')).response.status).toBe(200);
	});

	it('refuses each pending agreement not sent as true, with one error per field', async () => {
		const api = await signedIn(AGREEMENTS_BOTH_EMAIL);
		const result = await api.open.POST('/api/v1/accounts/me/agreements', {
			body: { accepted_terms: false } as { accepted_terms: boolean }
		});
		expect(result.response.status).toBe(422);
		expect(result.error).toEqual({
			code: 'validation_error',
			message: 'The request is not valid.',
			errors: [
				{ field: 'body.accepted_terms', code: 'required', message: 'Accept the Terms of Service.' },
				{ field: 'body.accepted_privacy', code: 'required', message: 'Accept the Privacy Policy.' }
			]
		});
		// Nothing was recorded.
		expect((await api.open.GET('/api/v1/me/matches')).response.status).toBe(403);
	});

	it('refuses a string "true"', async () => {
		mockStore.login(AGREEMENTS_PRIVACY_EMAIL, MOCK_PASSWORD);
		const response = await fetch('http://localhost/api/v1/accounts/me/agreements', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'X-CSRFToken': mockStore.state.csrfToken },
			body: JSON.stringify({ accepted_privacy: 'true' })
		});
		expect(response.status).toBe(422);
	});

	it('ignores the field of an agreement that is not pending', async () => {
		const api = await signedIn(AGREEMENTS_PRIVACY_EMAIL);
		const result = await api.open.POST('/api/v1/accounts/me/agreements', {
			body: { accepted_privacy: true }
		});
		expect(result.response.status).toBe(200);
		expect(result.data?.agreements.map((a) => a.accepted_version)).toEqual([3, 8]);
	});

	it('succeeds with nothing pending and changes nothing', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		const result = await api.open.POST('/api/v1/accounts/me/agreements', { body: {} });
		expect(result.response.status).toBe(200);
		expect(result.data?.agreements.every((a) => !a.pending)).toBe(true);
	});

	it('needs a CSRF token', async () => {
		mockStore.login(AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD);
		const response = await fetch('http://localhost/api/v1/accounts/me/agreements', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({ accepted_terms: true, accepted_privacy: true })
		});
		expect(response.status).toBe(403);
		expect(await response.json()).toMatchObject({ message: 'CSRF check Failed' });
	});
});

describe('moving a version mid-session', () => {
	it('holds an account that had accepted the earlier version', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		expect((await api.open.GET('/api/v1/me/matches')).response.status).toBe(200);
		mockStore.moveAgreementVersion('privacy_policy');
		const held = await api.open.GET('/api/v1/me/matches');
		expect(held.error).toEqual(HELD);
		const { data } = await api.open.GET('/api/v1/accounts/me/agreements');
		expect(data?.agreements[1]).toEqual({
			agreement: 'privacy_policy',
			current_version: 9,
			accepted_version: 8,
			pending: true
		});
	});
});
