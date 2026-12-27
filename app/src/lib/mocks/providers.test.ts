/**
 * The mock of sign-in with a provider (backend ADR 0151): the config, the pending sign-up, finishing
 * it, and the connected accounts. The provider itself is allauth's `dummy`, and `answerProvider`
 * stands in for the round trip, which no mock can answer because it is a page load. Made-up data.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import { MOCK_PASSWORD, MOCK_TOTP_CODE, TWO_FACTOR_EMAIL, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { answerProvider } from './providers';
import { mockStore } from './store';

useMockApi();

const NEW_EMAIL = 'new.player@example.com';
const NO_PLAYER_EMAIL = 'no.player@example.com';
const DETAILS = {
	birth_year: 1990,
	birth_month: 4,
	gender_division: 'womens' as const,
	first_name: 'Rowan',
	last_name: 'Fennimore',
	accepted_terms: true,
	accepted_privacy: true
};
const dummy = { provider: 'dummy', uid: 'made-up-1', email: NEW_EMAIL, verified: true };

let api: Api;
beforeEach(() => {
	mockStore.state.providers = [{ id: 'dummy', name: 'Dummy' }];
	api = cookieJarApi();
});

const config = () => api.allauth.GET('/_allauth/{client}/v1/config', { params: allauthParams });
const readSession = () =>
	api.allauth.GET('/_allauth/{client}/v1/auth/session', { params: allauthParams });
const pendingSignup = () =>
	api.allauth.GET('/_allauth/{client}/v1/auth/provider/signup', { params: allauthParams });
const finish = (body: Partial<typeof DETAILS> & { email: string }) =>
	api.allauth.POST('/_allauth/{client}/v1/auth/provider/signup', {
		params: allauthParams,
		body: { ...DETAILS, ...body }
	});
const listed = () =>
	api.allauth.GET('/_allauth/{client}/v1/account/providers', { params: allauthParams });
const disconnect = (uid: string, provider = 'dummy') =>
	api.allauth.DELETE('/_allauth/{client}/v1/account/providers', {
		params: allauthParams,
		body: { provider, account: uid }
	});
const flowIds = (result: { error?: unknown }) =>
	(result.error as { data: { flows: { id: string; is_pending?: boolean }[] } }).data.flows
		.filter((flow) => flow.is_pending)
		.map((flow) => flow.id);

/** An account that signed up with the provider: signed in, with no password. */
async function passwordless() {
	answerProvider(mockStore, dummy);
	expect((await finish({ email: NEW_EMAIL })).response.status).toBe(200);
}

async function signedIn(email = VERIFIED_EMAIL) {
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
}

const confirmIt = () =>
	api.allauth.POST('/_allauth/{client}/v1/auth/reauthenticate', {
		params: allauthParams,
		body: { password: MOCK_PASSWORD }
	});

describe('the config', () => {
	it('lists the providers that are on, and none by default', async () => {
		expect((await config()).data?.data.socialaccount).toEqual({
			providers: [{ id: 'dummy', name: 'Dummy', flows: ['provider_redirect', 'provider_token'] }]
		});
		mockStore.reset();
		expect((await config()).data?.data.socialaccount).toEqual({ providers: [] });
	});
});

describe('a sign-in with a provider', () => {
	it('waits for the sign-up when no account has it', async () => {
		answerProvider(mockStore, dummy);
		const session = await readSession();
		expect(session.response.status).toBe(401);
		expect(flowIds(session)).toEqual(['provider_signup']);
		expect((await pendingSignup()).data?.data.email).toEqual([
			{ email: NEW_EMAIL, verified: true, primary: true }
		]);
	});

	it('signs in to the account it is connected to, and stops at the code step', async () => {
		const account = mockStore.accountByEmail(TWO_FACTOR_EMAIL);
		if (!account) throw new Error('no account');
		account.providers = [{ provider: 'dummy', uid: 'made-up-1', connectedAt: 0 }];
		answerProvider(mockStore, dummy);
		expect(flowIds(await readSession())).toEqual(['mfa_authenticate']);
	});

	it('waits for the email of an account that has not verified it, and sends a new link', async () => {
		answerProvider(mockStore, { ...dummy, verified: false });
		await finish({ email: NEW_EMAIL });
		await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
		mockStore.state.outbox = [];
		answerProvider(mockStore, { ...dummy, verified: false });
		expect(flowIds(await readSession())).toEqual(['verify_email']);
		expect(mockStore.state.outbox).toMatchObject([{ kind: 'verify_email', to: NEW_EMAIL }]);
	});

	it('ends with DELETE auth/session', async () => {
		answerProvider(mockStore, dummy);
		await api.allauth.DELETE('/_allauth/{client}/v1/auth/session', { params: allauthParams });
		expect((await pendingSignup()).response.status).toBe(409);
	});
});

describe('POST auth/provider/signup', () => {
	it('is a 409 with nothing pending', async () => {
		expect((await finish({ email: NEW_EMAIL })).response.status).toBe(409);
	});

	it('signs in at once with the address the provider verified, and makes the player', async () => {
		await passwordless();
		const session = await readSession();
		expect(session.data?.data.user).toMatchObject({
			email: NEW_EMAIL,
			has_usable_password: false
		});
		expect(mockStore.playerOfAccount(NEW_EMAIL)?.firstName).toBe('Rowan');
		expect(mockStore.state.outbox).toEqual([]);
	});

	it.each([
		['an address the provider did not verify', { ...dummy, verified: false }, NEW_EMAIL],
		['another address', dummy, 'other.player@example.com'],
		['a taken address', dummy, VERIFIED_EMAIL]
	])('asks to verify %s', async (_, answer, email) => {
		answerProvider(mockStore, answer);
		const result = await finish({ email });
		expect(result.response.status).toBe(401);
		expect(flowIds(result)).toEqual(['verify_email']);
	});

	it('checks the details, and keeps the sign-up waiting', async () => {
		answerProvider(mockStore, dummy);
		const result = await finish({ email: NEW_EMAIL, first_name: '', accepted_terms: false });
		expect(result.response.status).toBe(400);
		expect(
			(result.error as { errors: { param: string }[] }).errors.map((e) => e.param).sort()
		).toEqual(['accepted_terms', 'first_name']);
		expect((await pendingSignup()).response.status).toBe(200);
	});

	it('refuses under 13 with no field, and ends the sign-up', async () => {
		answerProvider(mockStore, dummy);
		const result = await finish({ email: NEW_EMAIL, birth_year: new Date().getFullYear() - 8 });
		expect(result.error).toMatchObject({ errors: [{ code: 'signup_refused' }] });
		expect((await pendingSignup()).response.status).toBe(409);
	});

	it('is connected_other when another account took it meanwhile, and ends the sign-up', async () => {
		answerProvider(mockStore, dummy);
		const account = mockStore.accountByEmail(VERIFIED_EMAIL);
		if (account) account.providers = [{ provider: 'dummy', uid: 'made-up-1', connectedAt: 0 }];
		const result = await finish({ email: NEW_EMAIL });
		expect(result.error).toMatchObject({ errors: [{ code: 'connected_other' }] });
		expect((await pendingSignup()).response.status).toBe(409);
	});
});

// The backend ends the sign-up at every age refusal, the first and each later one (backend#844).
describe('an age refusal ends the sign-up that waits', () => {
	const child = { ...DETAILS, birth_year: new Date().getFullYear() - 8 };
	type Details = typeof DETAILS;

	const ageCheck = ({ birth_year, birth_month }: Details) =>
		api.allauth.POST('/_allauth/{client}/v1/auth/signup/age-check', {
			params: allauthParams,
			body: { birth_year, birth_month }
		});
	const passwordCheck = () =>
		api.allauth.POST('/_allauth/{client}/v1/auth/signup/password-check', {
			params: allauthParams,
			body: { password: 'a-fresh-mock-pass-42', email: NEW_EMAIL }
		});
	const emailSignup = (details: Details) =>
		api.allauth.POST('/_allauth/{client}/v1/auth/signup', {
			params: allauthParams,
			body: { ...details, email: NEW_EMAIL, password: 'a-fresh-mock-pass-42' }
		});
	const providerSignup = (details: Details) => finish({ ...details, email: NEW_EMAIL });
	const createPlayer = ({ birth_year, birth_month, gender_division }: Details) =>
		api.open.POST('/api/v1/me/player', {
			body: {
				birth_year,
				birth_month,
				gender_division,
				first_name: 'Rowan',
				last_name: 'Fennimore'
			}
		});

	/** Sign in to an account with no player, which is the only one that can create one. */
	async function withNoPlayer() {
		mockStore.signup(NO_PLAYER_EMAIL, MOCK_PASSWORD);
		const account = mockStore.accountByEmail(NO_PLAYER_EMAIL);
		if (account) account.verified = true;
		await signedIn(NO_PLAYER_EMAIL);
	}

	async function expectEnded() {
		// Creating a player needs a session, which would hide what waits.
		mockStore.state.session = null;
		expect(flowIds(await readSession())).not.toContain('provider_signup');
		expect((await pendingSignup()).response.status).toBe(409);
		expect((await finish({ email: NEW_EMAIL })).response.status).toBe(409);
	}

	it.each([
		['the age check', ageCheck],
		['email sign-up', emailSignup],
		['provider sign-up', providerSignup]
	])('at %s', async (_, send) => {
		answerProvider(mockStore, dummy);
		const refused = await send(child);
		expect(refused.error).toMatchObject({ errors: [{ code: 'signup_refused' }] });
		await expectEnded();
	});

	it('at POST me/player', async () => {
		await withNoPlayer();
		mockStore.state.providerSignup = dummy;
		expect((await createPlayer(child)).response.status).toBe(422);
		await expectEnded();
	});

	it.each([
		['the age check', ageCheck],
		['the password check', passwordCheck],
		['email sign-up', emailSignup],
		['provider sign-up', providerSignup]
	])('at %s, in a session refused before', async (_, send) => {
		answerProvider(mockStore, dummy);
		mockStore.state.signupRefused = true;
		const refused = await send(DETAILS);
		expect(refused.error).toMatchObject({ errors: [{ code: 'signup_refused' }] });
		await expectEnded();
	});

	it('at POST me/player, in a session refused before', async () => {
		await withNoPlayer();
		mockStore.state.providerSignup = dummy;
		mockStore.state.signupRefused = true;
		expect((await createPlayer(DETAILS)).response.status).toBe(422);
		await expectEnded();
	});
});

describe('the connected accounts', () => {
	it('is a 401 when nobody is signed in', async () => {
		expect((await listed()).response.status).toBe(401);
	});

	it('connects only after a recent confirmation, then disconnects', async () => {
		expect(answerProvider(mockStore, dummy, 'connect')).toBe('permission_denied');
		await signedIn();
		expect(answerProvider(mockStore, dummy, 'connect')).toBe('reauthentication_required');
		await confirmIt();
		expect(answerProvider(mockStore, dummy, 'connect')).toBeNull();
		expect((await listed()).data?.data).toMatchObject([
			{ uid: 'made-up-1', provider: { id: 'dummy', name: 'Dummy' } }
		]);
		const result = await disconnect('made-up-1');
		expect(result.data?.data).toEqual([]);
	});

	it('refuses to disconnect without a confirmation, and an account that is not there', async () => {
		await signedIn();
		await confirmIt();
		answerProvider(mockStore, dummy, 'connect');
		expect((await disconnect('unknown')).error).toMatchObject({
			errors: [{ code: 'account_not_found' }]
		});
		if (mockStore.state.session) mockStore.state.session.reauthAt = null;
		const refused = await disconnect('made-up-1');
		expect(refused.response.status).toBe(401);
		expect(refused.error).toMatchObject({ meta: { is_authenticated: true } });
	});

	it("is connected_other for one that is another account's", async () => {
		const other = mockStore.accountByEmail(TWO_FACTOR_EMAIL);
		if (other) other.providers = [{ provider: 'dummy', uid: 'made-up-1', connectedAt: 0 }];
		await signedIn();
		await confirmIt();
		expect(answerProvider(mockStore, dummy, 'connect')).toBe('connected_other');
	});
});

describe('an account with no password', () => {
	const setPassword = (new_password: string) =>
		api.allauth.POST('/_allauth/{client}/v1/account/password/change', {
			params: allauthParams,
			body: { new_password }
		});

	it("can't disconnect its last way to sign in, or confirm that it is them", async () => {
		await passwordless();
		expect((await disconnect('made-up-1')).error).toMatchObject({
			errors: [{ code: 'no_password' }]
		});
		const refused = await setPassword('a-fresh-mock-pass-42');
		expect(refused.response.status).toBe(401);
		expect(refused.error).toMatchObject({ data: { flows: [] }, meta: { is_authenticated: true } });
	});

	it('sets a first password after a two-factor step, with no current one', async () => {
		await passwordless();
		mockStore.turnOnTwoFactor(NEW_EMAIL);
		await api.allauth.POST('/_allauth/{client}/v1/auth/2fa/reauthenticate', {
			params: allauthParams,
			body: { code: MOCK_TOTP_CODE }
		});
		expect((await setPassword('a-fresh-mock-pass-42')).response.status).toBe(200);
		expect((await readSession()).data?.data.user.has_usable_password).toBe(true);
	});

	it('gets a password from the emailed reset, which disconnects and signs out', async () => {
		await passwordless();
		mockStore.requestPasswordReset(NEW_EMAIL);
		const key = mockStore.state.outbox.at(-1)?.key ?? '';
		expect(mockStore.resetPassword(key, 'a-fresh-mock-pass-42')).toBe(true);
		expect(mockStore.accountByEmail(NEW_EMAIL)?.providers).toEqual([]);
		expect((await readSession()).response.status).toBe(401);
	});
});
