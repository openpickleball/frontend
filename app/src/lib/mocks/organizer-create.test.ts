/**
 * The mock of `POST /api/v1/organizer/organizers` (`create_organizer`, #424): a signed-in account
 * with a verified login address creates an unverified organizer and is its only admin, up to a
 * limit per account. The schema's 422 comes first. No two-factor needed.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, type Api } from '../api';
import { MOCK_PASSWORD, ORGANIZER_EMAIL, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { ORGANIZER_CREATE_LIMIT, mockStore } from './store';

useMockApi();

async function signedIn(email = VERIFIED_EMAIL): Promise<Api> {
	const api = cookieJarApi();
	await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	return api;
}

const create = (api: Api, body: unknown) =>
	api.open.POST('/api/v1/organizer/organizers', { body: body as { name: string } });

describe('POST /api/v1/organizer/organizers', () => {
	it('is a 401 when nobody is signed in', async () => {
		const result = await create(cookieJarApi(), { name: 'Saltmarsh Open Play' });
		expect(result.response.status).toBe(401);
	});

	it('creates an unverified organizer with the account as its admin, and lists it', async () => {
		const api = await signedIn();
		const result = await create(api, { name: '  Saltmarsh Open Play ' });
		expect(result.response.status).toBe(201);
		expect(result.data).toEqual({
			organizer: expect.stringMatching(/^G-MOCK-\d{4}$/),
			name: 'Saltmarsh Open Play',
			role: 'admin',
			verified: false,
			verification_requested: false,
			in_trial: false,
			listed: false,
			trial: null
		});
		const list = await api.open.GET('/api/v1/organizer/organizers');
		expect(list.data).toEqual([result.data]);
	});

	it('gives each new organizer its own code', async () => {
		const api = await signedIn();
		const first = await create(api, { name: 'Saltmarsh Open Play' });
		const second = await create(api, { name: 'Fenwick Ladder' });
		expect(first.data?.organizer).not.toBe(second.data?.organizer);
	});

	it.each([
		[{}, 'missing'],
		[{ name: '   ' }, 'required'],
		[{ name: 'x'.repeat(201) }, 'too_long'],
		[{ name: 'Tab\u0007bell' }, 'invalid_characters'],
		[{ name: 3 }, 'string_type']
	])('is a 422 on name for %j', async (body, type) => {
		const api = await signedIn();
		const result = await create(api, body);
		expect(result.response.status).toBe(422);
		expect(result.error).toMatchObject({ errors: [{ field: 'body.name', code: type }] });
	});

	it('is a 422 on an extra field', async () => {
		const api = await signedIn();
		const result = await create(api, { name: 'Saltmarsh Open Play', website: 'https://x.example' });
		expect(result.response.status).toBe(422);
		expect(result.error).toMatchObject({ errors: [{ field: 'body.website' }] });
	});

	it('is a 403 for an account whose login address is not verified', async () => {
		const api = await signedIn();
		const account = mockStore.accountByEmail(VERIFIED_EMAIL);
		if (account) account.verified = false;
		const result = await create(api, { name: 'Saltmarsh Open Play' });
		expect(result.response.status).toBe(403);
		expect(result.error).toMatchObject({
			message: 'Verify your email address before creating an organizer.'
		});
	});

	it('is a 409 once the account is an admin of as many organizers as it may create', async () => {
		const api = await signedIn();
		for (let i = 0; i < ORGANIZER_CREATE_LIMIT; i++) {
			expect((await create(api, { name: `Ladder ${i}` })).response.status).toBe(201);
		}
		const result = await create(api, { name: 'One too many' });
		expect(result.response.status).toBe(409);
		expect(result.error).toMatchObject({ code: 'conflict' });
	});

	it('counts admin memberships only toward the limit', async () => {
		// The organizer account is an admin of one organizer already.
		const api = await signedIn(ORGANIZER_EMAIL);
		const admins = mockStore
			.accountByEmail(ORGANIZER_EMAIL)
			?.organizers?.filter((m) => m.role === 'admin').length;
		for (let i = 0; i < ORGANIZER_CREATE_LIMIT - (admins ?? 0); i++) {
			expect((await create(api, { name: `Ladder ${i}` })).response.status).toBe(201);
		}
		expect((await create(api, { name: 'One too many' })).response.status).toBe(409);
	});
});
