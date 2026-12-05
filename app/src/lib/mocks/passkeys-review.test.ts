/**
 * Review round 1 of frontend#440 for the mocks: the two-factor stage's passkey answers 401 once
 * no stage is pending, as allauth does (C1), the OPEN API counts a passkey as two-factor, as the
 * backend's `has_mfa` does (C12), and the saved state's key changed with its shape (C19).
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import { MOCK_PASSWORD, MOCK_TOTP_CODE, TWO_FACTOR_EMAIL, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const AUTHENTICATE = '/_allauth/{client}/v1/auth/webauthn/authenticate' as const;

async function signedIn(email: string): Promise<Api> {
	mockStore.logout();
	const api = cookieJarApi();
	await api.initCsrf();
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
	return api;
}

describe('C1: the passkey two-factor stage with no stage pending', () => {
	it('answers the options and the passkey with 401, signed out', async () => {
		const api = await signedIn(VERIFIED_EMAIL);
		mockStore.logout();
		const options = await api.allauth.GET(AUTHENTICATE, { params: allauthParams });
		expect(options.response.status).toBe(401);
		expect(
			(options.error as unknown as { meta?: { is_authenticated?: boolean } }).meta?.is_authenticated
		).toBe(false);
		const sent = await api.allauth.POST(AUTHENTICATE, {
			params: allauthParams,
			body: { credential: { id: 'made-up' } } as never
		});
		expect(sent.response.status).toBe(401);
	});
});

describe('C12: a passkey counts as two-factor in the OPEN API', () => {
	/** A two-factor admin with a new organizer, whose app is then swapped for a passkey. */
	async function passkeyOnlyAdmin() {
		const api = await signedIn(TWO_FACTOR_EMAIL);
		const created = await api.open.POST('/api/v1/organizer/organizers', {
			body: { name: 'Saltmarsh Open Play' }
		});
		const account = mockStore.accountByEmail(TWO_FACTOR_EMAIL);
		if (!account) throw new Error('No two-factor account');
		mockStore.addPasskey(account, 'Made-up phone', 'made-up-credential');
		delete account.totp;
		return { api, code: created.data?.organizer as string };
	}

	it('lists club grants for an admin whose only method is a passkey', async () => {
		const { api, code } = await passkeyOnlyAdmin();
		const grants = await api.open.GET('/api/v1/organizer/organizers/{code}/club-grants', {
			params: { path: { code } }
		});
		expect(grants.response.status).toBe(200);
	});

	it('asks a passkey-only admin to confirm the two-factor method again for a step-up', async () => {
		const { api, code } = await passkeyOnlyAdmin();
		mockStore.ageSteps();
		const refused = await api.open.POST(
			'/api/v1/organizer/organizers/{code}/verification-request',
			{ params: { path: { code } }, body: {} as never }
		);
		expect(refused.response.status).toBe(403);
		expect(JSON.stringify(refused.error)).toContain('Confirm your two-factor method again');
	});
});

describe('C19: the saved mock state', () => {
	it('uses a new key, since its shape gained passkeys and a challenge', () => {
		const source = readFileSync(resolve(import.meta.dirname, 'browser.ts'), 'utf8');
		expect(source).toContain("'open-mock-state-v5'");
	});
});
