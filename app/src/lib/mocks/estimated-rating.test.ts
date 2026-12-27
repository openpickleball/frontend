/**
 * The player's own estimated rating (backend#870, v0.3.0) against the mock handlers: given at
 * sign-up or when the player is created, shown only to the player, and removed for good with null.
 * Read from the backend's `apps/players/estimate.py`, `schemas.py` and `apps/accounts/forms.py`.
 * Every name and date here is made up.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { allauthParams, unwrap, type Api } from '../api';
import { MOCK_PASSWORD, VERIFIED_EMAIL, WAITING_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { answerProvider } from './providers';
import { mockStore } from './store';

useMockApi();

const PASSWORD = 'a-fine-password-9';
const EMAIL = 'estimate.new@example.com';
const RANGE = 'Enter a number from 2.00 to 8.00.';
const DECIMALS = 'Enter at most two decimal places.';
const REMOVE_ONLY = "Your estimated rating can't be changed, only removed.";
const NAMES = {
	birth_year: 1990,
	birth_month: 6,
	gender_division: 'mens',
	first_name: 'Sam',
	last_name: 'Rivera'
};
const AGREED = { accepted_terms: true, accepted_privacy: true };
/** What the backend refuses, with its code and message. */
const REFUSED: [value: unknown, code: string, message: string][] = [
	['abc', 'invalid', RANGE],
	['3,5', 'invalid', RANGE],
	['3.', 'invalid', RANGE],
	['.5', 'invalid', RANGE],
	['+3', 'invalid', RANGE],
	['3e0', 'invalid', RANGE],
	['٣', 'invalid', RANGE],
	['3'.padStart(33, '0'), 'invalid', RANGE],
	[true, 'invalid', RANGE],
	[['3'], 'invalid', RANGE],
	['1.99', 'min_value', RANGE],
	['-3', 'min_value', RANGE],
	[1.5, 'min_value', RANGE],
	['8.01', 'max_value', RANGE],
	['8.00000000000000000001', 'max_value', RANGE],
	['8.001', 'max_value', RANGE],
	['3.255', 'max_decimal_places', DECIMALS],
	[3.255, 'max_decimal_places', DECIMALS],
	['3.500', 'max_decimal_places', DECIMALS]
];
/** What it takes, and how it writes it back. */
const TAKEN: [value: unknown, stored: string | null][] = [
	['3', '3.00'],
	['3.5', '3.50'],
	[' 3.50 ', '3.50'],
	['03.25', '3.25'],
	['2.00', '2.00'],
	['8.00', '8.00'],
	[4, '4.00'],
	[4.25, '4.25'],
	['', null],
	['   ', null],
	[null, null]
];

let api: Api;
beforeEach(async () => {
	api = cookieJarApi();
	await api.initCsrf();
});

const signup = (extra: Record<string, unknown> = {}) =>
	api.allauth.POST('/_allauth/{client}/v1/auth/signup', {
		params: allauthParams,
		body: { ...NAMES, ...AGREED, email: EMAIL, password: PASSWORD, ...extra } as never
	});

async function verify() {
	const key = mockStore.state.outbox.findLast((mail) => mail.kind === 'verify_email')?.key;
	await api.allauth.POST('/_allauth/{client}/v1/auth/email/verify', {
		params: allauthParams,
		body: { key: key as string }
	});
}

async function login(email: string, password = MOCK_PASSWORD) {
	const { response } = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password }
	});
	expect(response.status).toBe(200);
}

const own = () => unwrap(api.open.GET('/api/v1/me/player'));
const waiting = () => unwrap(api.open.GET('/api/v1/me/signup-details'));
const create = (body: Record<string, unknown>) =>
	api.open.POST('/api/v1/me/player', { body: body as never });
const patch = (body: Record<string, unknown>) =>
	api.open.PATCH('/api/v1/me/player', { body: body as never });
const issues = (result: { error?: unknown }) =>
	(result.error as { errors: { param?: string; field?: string; code: string; message: string }[] })
		.errors;

describe('sign-up', () => {
	it.each(REFUSED)('refuses %j with %s', async (value, code, message) => {
		const result = await signup({ estimated_rating: value });
		expect(result.response.status).toBe(400);
		expect(issues(result)).toEqual([{ param: 'estimated_rating', code, message }]);
		expect(mockStore.accountByEmail(EMAIL)).toBeUndefined();
	});

	it('names it after the city and region, and before the agreements', async () => {
		const result = await signup({
			region: 5,
			estimated_rating: 'abc',
			accepted_terms: false
		});
		expect(issues(result).map((issue) => issue.param)).toEqual([
			'region',
			'estimated_rating',
			'accepted_terms'
		]);
	});

	it.each(TAKEN)('gives the player it makes %j as %j', async (value, stored) => {
		await signup({ estimated_rating: value });
		await verify();
		await login(EMAIL, PASSWORD);
		const player = await own();
		expect(player.estimated_rating).toBe(stored);
		expect(player.estimated_rating_given_at).toEqual(stored === null ? null : expect.any(String));
	});

	it('gives none when the key is left out', async () => {
		await signup();
		await verify();
		await login(EMAIL, PASSWORD);
		expect(await own()).toMatchObject({ estimated_rating: null, estimated_rating_given_at: null });
	});

	it('works the same with a provider', async () => {
		mockStore.state.providers = [{ id: 'dummy', name: 'Dummy' }];
		answerProvider(mockStore, { provider: 'dummy', uid: 'made-up', email: EMAIL, verified: true });
		const finish = (estimate: string) =>
			api.allauth.POST('/_allauth/{client}/v1/auth/provider/signup', {
				params: allauthParams,
				body: { ...NAMES, ...AGREED, email: EMAIL, estimated_rating: estimate } as never
			});
		expect(issues(await finish('9'))).toEqual([
			{ param: 'estimated_rating', code: 'max_value', message: RANGE }
		]);
		expect((await finish('3.5')).response.status).toBe(200);
		expect((await own()).estimated_rating).toBe('3.50');
	});
});

describe('details that wait', () => {
	beforeEach(async () => {
		mockStore.storeSignupDetails(WAITING_EMAIL, {
			...mockStore.storedSignupDetails(WAITING_EMAIL)!,
			estimatedRating: '3.25'
		});
		await login(WAITING_EMAIL);
	});

	it('show the estimate, or null without one', async () => {
		expect((await waiting()).estimated_rating).toBe('3.25');
		mockStore.accountByEmail(WAITING_EMAIL)!.signupDetails!.estimatedRating = undefined;
		expect((await waiting()).estimated_rating).toBeNull();
	});

	it.each([{}, { estimated_rating: null }, { estimated_rating: '' }])(
		'are confirmed with the estimate by %j',
		async (body) => {
			const made = await create(body);
			expect(made.response.status).toBe(201);
			expect(made.data).toMatchObject({
				estimated_rating: '3.25',
				estimated_rating_given_at: expect.any(String)
			});
		}
	);

	it('are not confirmed by an estimate alone: the rest is missing, and they stay', async () => {
		const result = await create({ estimated_rating: '4' });
		expect(result.response.status).toBe(422);
		expect(issues(result).map((issue) => [issue.field, issue.code])).toEqual([
			['body.first_name', 'missing'],
			['body.last_name', 'missing'],
			['body.birth_year', 'missing'],
			['body.birth_month', 'missing'],
			['body.gender_division', 'missing']
		]);
		expect((await waiting()).estimated_rating).toBe('3.25');
	});

	it('are replaced with the estimate sent, or with none', async () => {
		const made = await create(NAMES);
		expect(made.data).toMatchObject({ estimated_rating: null, estimated_rating_given_at: null });
	});

	it('are in the data export with the estimate', () => {
		mockStore.state.dataExports = [{ email: WAITING_EMAIL, key: 'k' }];
		expect(mockStore.takeDataExport(WAITING_EMAIL, 'k')?.signup_hold?.estimated_rating).toBe(
			'3.25'
		);
	});
});

describe('creating the player from the body', () => {
	beforeEach(async () => {
		delete mockStore.accountByEmail(WAITING_EMAIL)!.signupDetails;
		await login(WAITING_EMAIL);
	});

	it.each(REFUSED)('refuses %j with %s', async (value, code, message) => {
		const result = await create({ ...NAMES, estimated_rating: value });
		expect(result.response.status).toBe(422);
		expect(issues(result)).toEqual([{ field: 'body.estimated_rating', code, message }]);
	});

	it.each(TAKEN)('takes %j as %j', async (value, stored) => {
		const made = await create({ ...NAMES, estimated_rating: value });
		expect(made.response.status).toBe(201);
		expect(made.data?.estimated_rating).toBe(stored);
	});

	it('changes nothing for a player that exists', async () => {
		await create({ ...NAMES, estimated_rating: '3' });
		const again = await create({ ...NAMES, estimated_rating: '5' });
		expect(again.response.status).toBe(200);
		expect(again.data?.estimated_rating).toBe('3.00');
	});
});

describe('PATCH me/player', () => {
	beforeEach(async () => {
		Object.assign(mockStore.playerOfAccount(VERIFIED_EMAIL)!, {
			estimatedRating: '3.50',
			estimatedRatingGivenAt: '2026-12-01T12:00:00.000Z'
		});
		await login(VERIFIED_EMAIL);
	});

	it.each(['3.50', '4', '', 4, false])('refuses %j, and changes nothing', async (value) => {
		const result = await patch({ estimated_rating: value, city: 'Vexmoor' });
		expect(result.response.status).toBe(422);
		expect(issues(result)).toEqual([
			{ field: 'body.estimated_rating', code: 'set_once', message: REMOVE_ONLY }
		]);
		const player = await own();
		expect(player.estimated_rating).toBe('3.50');
		expect(player.city).not.toBe('Vexmoor');
	});

	it('clears the estimate and its time with null, and again', async () => {
		for (let time = 0; time < 2; time++) {
			const result = await patch({ estimated_rating: null });
			expect(result.response.status).toBe(200);
			expect(result.data).toMatchObject({
				estimated_rating: null,
				estimated_rating_given_at: null
			});
		}
		expect((await own()).estimated_rating).toBeNull();
	});

	it('leaves the estimate alone when another field changes', async () => {
		expect((await patch({ city: 'Vexmoor' })).data).toMatchObject({
			city: 'Vexmoor',
			estimated_rating: '3.50',
			estimated_rating_given_at: '2026-12-01T12:00:00.000Z'
		});
	});
});

describe('a saved snapshot', () => {
	it('is kept with estimates in it, and without the field', () => {
		mockStore.playerOfAccount(VERIFIED_EMAIL)!.estimatedRating = '3.50';
		expect(mockStore.restore(mockStore.snapshot())).toBe(true);
		expect(mockStore.playerOfAccount(VERIFIED_EMAIL)!.estimatedRating).toBe('3.50');
		mockStore.reset();
		expect(mockStore.restore(mockStore.snapshot())).toBe(true);
	});

	it.each([
		['player', (saved: Saved) => (saved.players[0].estimatedRating = 3.5)],
		[
			'waiting details',
			(saved: Saved) =>
				(saved.accounts.find((a) => a.email === WAITING_EMAIL)!.signupDetails!.estimatedRating =
					3.5)
		]
	])('is dropped when a %s has the estimate as a number', (_, spoil) => {
		const saved = JSON.parse(mockStore.snapshot()) as Saved;
		spoil(saved);
		expect(mockStore.restore(JSON.stringify(saved))).toBe(false);
	});
});

type Saved = {
	players: { estimatedRating?: unknown }[];
	accounts: { email: string; signupDetails?: { estimatedRating?: unknown } }[];
};
