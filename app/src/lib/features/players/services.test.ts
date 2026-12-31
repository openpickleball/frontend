import { HttpResponse, http } from 'msw';
import { beforeEach, describe, expect, it } from 'vitest';
import { AppError, allauthParams, createApi, type Api } from '#lib/api/index.js';
import { buildCode } from '#lib/domain/index.js';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL, WAITING_EMAIL } from '#lib/mocks/fixtures.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { shownAge } from '#lib/mocks/player-rules.js';
import { mockStore } from '#lib/mocks/store.js';
import { createMyCode } from './my-code.svelte.js';
import {
	AGE_REFUSAL_MESSAGE,
	createMyPlayer,
	fetchMyEmails,
	fetchMyPlayer,
	fetchMyProfile,
	fetchMySettings,
	fetchMySignupDetails,
	fetchPlayerProfile,
	fetchRatingHistory,
	fetchRatings,
	updateMyEmail,
	mySettingsSaves,
	noteOwnChange,
	removeMyEstimate,
	updateMyPlace,
	updateMySettings
} from './services.js';

useMockApi();

const BASE = 'http://localhost';
const tamsin = PLAYERS.find((p) => p.key === 'tamsin') as (typeof PLAYERS)[number];
const playerCode = (key: string) => PLAYERS.find((p) => p.key === key)?.code as string;

/** The real client with a cookie jar, as a browser has, recording each call and its body. */
function browserApi() {
	const jar = new Map<string, string>();
	const calls: { call: string; body: unknown }[] = [];
	const fetchWithJar: typeof fetch = async (input, init) => {
		const request = new Request(input, init);
		const text = await request.clone().text();
		calls.push({
			call: `${request.method} ${new URL(request.url).pathname}`,
			body: text ? JSON.parse(text) : undefined
		});
		const response = await fetch(request);
		for (const line of response.headers.getSetCookie()) {
			const [pair] = line.split(';');
			const [name, ...value] = pair.split('=');
			jar.set(name.trim(), value.join('='));
		}
		return response;
	};
	const getCookies = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
	return { api: createApi({ baseUrl: BASE, fetch: fetchWithJar, getCookies }), calls };
}

let api: Api;
let calls: { call: string; body: unknown }[];

async function signIn(email: string) {
	const result = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(result.response.status).toBe(200);
	calls.length = 0;
}

const FRESH = 'fresh@example.com';

/** Sign in as a verified account with no player. */
async function signInFresh() {
	mockStore.state.accounts.push({
		email: FRESH,
		password: MOCK_PASSWORD,
		verified: true,
		active: true
	});
	await signIn(FRESH);
}

beforeEach(async () => {
	const browser = browserApi();
	api = browser.api;
	calls = browser.calls;
	await api.initCsrf();
});

describe('fetchMyPlayer', () => {
	it('reads the code, display name and division from me/player with the client it is given', async () => {
		await signIn(VERIFIED_EMAIL);
		expect(await fetchMyPlayer({ api })).toEqual({
			code: tamsin.code,
			displayName: tamsin.displayName,
			firstName: tamsin.firstName,
			division: 'doubles_women',
			city: 'Zorvale',
			region: 'Quenmarch',
			picture: null,
			birthYear: 1988,
			birthMonth: 4
		});
		expect(calls.map((c) => c.call)).toEqual(['GET /api/v1/me/player']);
	});

	it("is 'none' for an account with no player (404)", async () => {
		await signInFresh();
		expect(await fetchMyPlayer({ api })).toBe('none');
	});

	it('throws a 405, so the app shows its error state', async () => {
		await signIn(VERIFIED_EMAIL);
		server.use(
			http.get('*/api/v1/me/player', () => new HttpResponse(null, { status: 405 }), {
				once: true
			})
		);
		await expect(fetchMyPlayer({ api })).rejects.toMatchObject({ status: 405 });
	});

	it('throws a server error for a code that does not parse', async () => {
		await signIn(VERIFIED_EMAIL);
		server.use(
			http.get(
				'*/api/v1/me/player',
				() =>
					HttpResponse.json({
						...mockStore.myPlayerOut(mockStore.playerByCode(tamsin.code)!),
						code: '???'
					}),
				{ once: true }
			)
		);
		await expect(fetchMyPlayer({ api })).rejects.toMatchObject({ kind: 'server' });
	});

	it('throws a 401 when nobody is signed in', async () => {
		await expect(fetchMyPlayer({ api })).rejects.toMatchObject({ status: 401 });
	});
});

describe('fetchMySignupDetails', () => {
	it('reads the waiting details from me/signup-details', async () => {
		await signIn(WAITING_EMAIL);
		expect(await fetchMySignupDetails({ api })).toEqual({
			firstName: 'Odile',
			lastName: 'Varnum',
			birthYear: 1988,
			birthMonth: 3,
			genderDivision: 'womens',
			city: 'Larchmere',
			region: 'Fennmoor',
			estimatedRating: null
		});
		expect(calls.map((c) => c.call)).toEqual(['GET /api/v1/me/signup-details']);
	});

	it('reads the estimate that waits, and none from a backend without the field', async () => {
		await signIn(WAITING_EMAIL);
		mockStore.accountByEmail(WAITING_EMAIL)!.signupDetails!.estimatedRating = '3.50';
		expect(await fetchMySignupDetails({ api })).toMatchObject({ estimatedRating: '3.50' });
		server.use(
			http.get(
				'*/api/v1/me/signup-details',
				() =>
					HttpResponse.json({
						first_name: 'Odile',
						last_name: 'Varnum',
						birth_year: 1988,
						birth_month: 3,
						gender_division: 'womens',
						city: '',
						region: ''
					}),
				{ once: true }
			)
		);
		expect(await fetchMySignupDetails({ api })).toMatchObject({ estimatedRating: null });
	});

	it("is 'none' when no details wait (404)", async () => {
		await signInFresh();
		expect(await fetchMySignupDetails({ api })).toBe('none');
	});

	it('throws a 401 when nobody is signed in', async () => {
		await expect(fetchMySignupDetails({ api })).rejects.toMatchObject({ status: 401 });
	});

	it('throws a 405 and a 5xx, so the app shows its error state', async () => {
		await signIn(WAITING_EMAIL);
		for (const status of [405, 500]) {
			server.use(
				http.get('*/api/v1/me/signup-details', () => new HttpResponse(null, { status }), {
					once: true
				})
			);
			await expect(fetchMySignupDetails({ api })).rejects.toMatchObject({ status });
		}
	});

	it('throws a network error when there is no answer', async () => {
		await signIn(WAITING_EMAIL);
		server.use(http.get('*/api/v1/me/signup-details', () => HttpResponse.error(), { once: true }));
		await expect(fetchMySignupDetails({ api })).rejects.toMatchObject({ kind: 'network' });
	});

	it('throws a server error for a gender it does not know', async () => {
		await signIn(WAITING_EMAIL);
		server.use(
			http.get(
				'*/api/v1/me/signup-details',
				() =>
					HttpResponse.json({
						first_name: 'Odile',
						last_name: 'Varnum',
						birth_year: 1988,
						birth_month: 3,
						gender_division: 'other',
						city: '',
						region: ''
					}),
				{ once: true }
			)
		);
		await expect(fetchMySignupDetails({ api })).rejects.toMatchObject({ kind: 'server' });
	});
});

describe('fetchMySettings', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it('maps me/player to the name and privacy settings', async () => {
		const player = mockStore.playerByCode(tamsin.code);
		if (player) {
			player.privacy.stats_visibility = 'private';
			player.privacy.age_group_visibility = 'private';
			player.privacy.search_visibility = 'private';
		}
		expect(await fetchMySettings({ api })).toEqual({
			displayName: tamsin.displayName,
			nameLocked: false,
			privacy: {
				stats: 'private',
				club: 'signed_in',
				city_region: 'signed_in',
				gender_division: 'signed_in',
				age_group: 'private',
				search: 'private',
				ranking: 'signed_in',
				area_ranking: 'signed_in',
				picture: 'signed_in',
				name: 'full'
			},
			// Tamsin has no picture but may upload one, so the setting matters.
			pictureRelevant: true
		});
		expect(calls.map((c) => c.call)).toEqual(['GET /api/v1/me/player']);
	});

	it('is null when the backend has no me/player (405)', async () => {
		server.use(
			http.get('*/api/v1/me/player', () => new HttpResponse(null, { status: 405 }), {
				once: true
			})
		);
		expect(await fetchMySettings({ api })).toBeNull();
	});

	it('throws other failures', async () => {
		server.use(
			http.get(
				'*/api/v1/me/player',
				() =>
					HttpResponse.json(
						{ code: 'server_error', message: 'Server error.', errors: [] },
						{ status: 500 }
					),
				{ once: true }
			)
		);
		await expect(fetchMySettings({ api })).rejects.toBeInstanceOf(AppError);
	});
});

describe('fetchMyEmails', () => {
	it('gives the two email choices from me/player, and nothing else', async () => {
		await signIn(VERIFIED_EMAIL);
		const player = mockStore.playerByCode(tamsin.code);
		if (player) player.ratingChangeEmails = false;
		expect(await fetchMyEmails({ api })).toEqual({
			recorded_match_emails: true,
			rating_change_emails: false
		});
		expect(calls.map((c) => c.call)).toEqual(['GET /api/v1/me/player']);
	});

	it.each([404, 405])('is null on a %i, with no player to read', async (status) => {
		await signIn(VERIFIED_EMAIL);
		server.use(
			http.get('*/api/v1/me/player', () => new HttpResponse(null, { status }), { once: true })
		);
		expect(await fetchMyEmails({ api })).toBeNull();
	});

	it('throws other failures', async () => {
		await signIn(VERIFIED_EMAIL);
		server.use(
			http.get('*/api/v1/me/player', () => new HttpResponse(null, { status: 500 }), { once: true })
		);
		await expect(fetchMyEmails({ api })).rejects.toBeInstanceOf(AppError);
	});
});

describe('updateMyEmail', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it('sends only the one choice, as a top-level boolean, and gives back what is held', async () => {
		expect(await updateMyEmail('recorded_match_emails', false, { api })).toEqual({
			recorded_match_emails: false,
			rating_change_emails: true
		});
		expect(await updateMyEmail('rating_change_emails', false, { api })).toEqual({
			recorded_match_emails: false,
			rating_change_emails: false
		});
		await updateMyEmail('recorded_match_emails', true, { api });
		expect(calls).toEqual([
			{ call: 'PATCH /api/v1/me/player', body: { recorded_match_emails: false } },
			{ call: 'PATCH /api/v1/me/player', body: { rating_change_emails: false } },
			{ call: 'PATCH /api/v1/me/player', body: { recorded_match_emails: true } }
		]);
	});

	it('throws a failed save', async () => {
		server.use(
			http.patch('*/api/v1/me/player', () => new HttpResponse(null, { status: 500 }), {
				once: true
			})
		);
		await expect(updateMyEmail('recorded_match_emails', false, { api })).rejects.toBeInstanceOf(
			AppError
		);
	});
});

describe('mySettingsSaves', () => {
	it('counts each save of the settings or the place, and no failed one', async () => {
		const before = mySettingsSaves();
		// Signed out, so the save is refused.
		await expect(
			updateMySettings({ privacy: { stats: 'private' } }, { api })
		).rejects.toBeInstanceOf(AppError);
		expect(mySettingsSaves()).toBe(before);
		await signIn(VERIFIED_EMAIL);
		await updateMySettings({ privacy: { stats: 'private' } }, { api });
		await updateMyPlace({ city: null, region: null }, { api });
		expect(mySettingsSaves()).toBe(before + 2);
		noteOwnChange();
		expect(mySettingsSaves()).toBe(before + 3);
	});
});

describe('updateMySettings', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it('sends only what changes, with the backend field names', async () => {
		await updateMySettings({ privacy: { stats: 'private' } }, { api });
		await updateMySettings({ privacy: { name: 'first_last_initial' } }, { api });
		expect(calls).toEqual([
			{ call: 'PATCH /api/v1/me/player', body: { privacy: { stats_visibility: 'private' } } },
			{
				call: 'PATCH /api/v1/me/player',
				body: { privacy: { name_format: 'first_last_initial' } }
			}
		]);
	});

	it('sends the gender and age group with their backend names, and saves them', async () => {
		const division = await updateMySettings({ privacy: { gender_division: 'private' } }, { api });
		const age = await updateMySettings({ privacy: { age_group: 'private' } }, { api });
		expect(calls).toEqual([
			{
				call: 'PATCH /api/v1/me/player',
				body: { privacy: { gender_division_visibility: 'private' } }
			},
			{ call: 'PATCH /api/v1/me/player', body: { privacy: { age_group_visibility: 'private' } } }
		]);
		expect(division.privacy.gender_division).toBe('private');
		expect(age.privacy).toMatchObject({ gender_division: 'private', age_group: 'private' });
		expect(mockStore.playerByCode(tamsin.code)?.privacy).toMatchObject({
			gender_division_visibility: 'private',
			age_group_visibility: 'private'
		});
	});

	it('sends player search as search_visibility, and saves it', async () => {
		const saved = await updateMySettings({ privacy: { search: 'private' } }, { api });
		expect(calls).toEqual([
			{ call: 'PATCH /api/v1/me/player', body: { privacy: { search_visibility: 'private' } } }
		]);
		expect(saved.privacy.search).toBe('private');
		expect(mockStore.playerByCode(tamsin.code)?.privacy.search_visibility).toBe('private');
	});

	it('reads and sends Clubs as club_visibility, never by its old name', async () => {
		const saved = await updateMySettings({ privacy: { club: 'private' } }, { api });
		expect(calls).toEqual([
			{ call: 'PATCH /api/v1/me/player', body: { privacy: { club_visibility: 'private' } } }
		]);
		expect(saved.privacy.club).toBe('private');
		expect(mockStore.playerByCode(tamsin.code)?.privacy.club_visibility).toBe('private');
	});

	it('sends the gender as gender_division_visibility', async () => {
		const saved = await updateMySettings({ privacy: { gender_division: 'private' } }, { api });
		expect(calls[0]).toEqual({
			call: 'PATCH /api/v1/me/player',
			body: { privacy: { gender_division_visibility: 'private' } }
		});
		expect(saved.privacy.gender_division).toBe('private');
	});

	it('reads and sends none of the settings ADR 0097 retired', async () => {
		const settings = await fetchMySettings({ api });
		for (const key of ['match_history', 'rating_history', 'rating']) {
			expect(settings?.privacy).not.toHaveProperty(key);
		}
	});

	it('returns the settings the backend holds, with the name it built', async () => {
		const saved = await updateMySettings({ privacy: { name: 'first_last_initial' } }, { api });
		expect(saved.displayName).toBe('Tamsin V.');
		expect(saved.privacy.name).toBe('first_last_initial');
		expect(saved.privacy.stats).toBe('signed_in');
		expect(mockStore.playerByCode(tamsin.code)?.displayName).toBe('Tamsin V.');
	});

	it("reads the lock, and keeps the backend's refusal of the full name", async () => {
		const player = mockStore.playerByCode(tamsin.code);
		if (player) {
			player.birthYear = new Date().getFullYear() - 15;
			player.birthMonth = 1;
			player.privacy.name_format = 'first_last_initial';
			player.displayName = 'Tamsin V.';
		}
		expect(await fetchMySettings({ api })).toMatchObject({
			displayName: 'Tamsin V.',
			nameLocked: true,
			privacy: { name: 'first_last_initial' }
		});
		const refused = updateMySettings({ privacy: { name: 'full' } }, { api });
		await expect(refused).rejects.toBeInstanceOf(AppError);
		await expect(refused).rejects.toMatchObject({
			status: 422,
			fields: { 'privacy.name_format': ['Your full last name can be shown only from age 18.'] }
		});
		expect(mockStore.playerByCode(tamsin.code)?.displayName).toBe('Tamsin V.');
	});
});

describe('fetchMyProfile', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it('maps me/player to the profile details', async () => {
		expect(await fetchMyProfile({ api })).toEqual({
			displayName: tamsin.displayName,
			nameLocked: false,
			birthMonth: tamsin.birthMonth,
			birthYear: tamsin.birthYear,
			genderDivision: tamsin.genderDivision,
			city: tamsin.city,
			region: tamsin.region,
			estimatedRating: null,
			picture: null,
			pictureUploadAllowed: true
		});
		expect(calls.map((c) => c.call)).toEqual(['GET /api/v1/me/player']);
	});

	it('reads the name lock for a player aged 13 to 17', async () => {
		const player = mockStore.playerByCode(tamsin.code);
		if (player) {
			player.birthYear = new Date().getFullYear() - 15;
			player.birthMonth = 1;
		}
		expect(await fetchMyProfile({ api })).toMatchObject({ nameLocked: true });
	});

	it.each([404, 405])('is null when me/player answers %i', async (status) => {
		server.use(
			http.get('*/api/v1/me/player', () => new HttpResponse(null, { status }), { once: true })
		);
		expect(await fetchMyProfile({ api })).toBeNull();
	});

	it('throws other failures', async () => {
		server.use(
			http.get(
				'*/api/v1/me/player',
				() =>
					HttpResponse.json(
						{ code: 'server_error', message: 'Server error.', errors: [] },
						{ status: 500 }
					),
				{ once: true }
			)
		);
		await expect(fetchMyProfile({ api })).rejects.toBeInstanceOf(AppError);
	});
});

describe('updateMyPlace', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it('sends only the city and region, and returns the profile the backend holds', async () => {
		const saved = await updateMyPlace({ city: 'Brindlewick', region: 'Ostmere' }, { api });
		expect(calls).toEqual([
			{ call: 'PATCH /api/v1/me/player', body: { city: 'Brindlewick', region: 'Ostmere' } }
		]);
		expect(saved).toMatchObject({
			displayName: tamsin.displayName,
			city: 'Brindlewick',
			region: 'Ostmere'
		});
		expect(mockStore.playerByCode(tamsin.code)).toMatchObject({
			city: 'Brindlewick',
			region: 'Ostmere'
		});
	});

	it('clears both with null', async () => {
		const saved = await updateMyPlace({ city: null, region: null }, { api });
		expect(calls[0]).toEqual({
			call: 'PATCH /api/v1/me/player',
			body: { city: null, region: null }
		});
		expect(saved).toMatchObject({ city: '', region: '' });
	});

	it("keeps the backend's refusal for the city", async () => {
		const refused = updateMyPlace({ city: 'x'.repeat(500), region: null }, { api });
		await expect(refused).rejects.toMatchObject({
			status: 422,
			fields: { city: [expect.stringMatching(/at most/)] }
		});
	});
});

describe('removeMyEstimate', () => {
	beforeEach(async () => {
		Object.assign(mockStore.playerByCode(tamsin.code)!, {
			estimatedRating: '3.50',
			estimatedRatingGivenAt: '2026-12-01T12:00:00.000Z'
		});
		await signIn(VERIFIED_EMAIL);
	});

	it('sends exactly a null estimate, and gives back what is held', async () => {
		expect((await fetchMyProfile({ api }))?.estimatedRating).toBe('3.50');
		calls.length = 0;
		expect(await removeMyEstimate({ api })).toBeNull();
		expect(calls).toEqual([{ call: 'PATCH /api/v1/me/player', body: { estimated_rating: null } }]);
		expect((await fetchMyProfile({ api }))?.estimatedRating).toBeNull();
	});

	it('throws a failed removal', async () => {
		server.use(
			http.patch('*/api/v1/me/player', () => new HttpResponse(null, { status: 503 }), {
				once: true
			})
		);
		await expect(removeMyEstimate({ api })).rejects.toBeInstanceOf(AppError);
	});

	it('is the only save that names the estimate: the others leave it', async () => {
		await updateMyPlace({ city: null, region: null }, { api });
		await updateMySettings({ privacy: { stats: 'private' } }, { api });
		await updateMyEmail('rating_change_emails', false, { api });
		expect(calls.map(({ body }) => body)).toEqual([
			{ city: null, region: null },
			{ privacy: { stats_visibility: 'private' } },
			{ rating_change_emails: false }
		]);
		expect((await fetchMyProfile({ api }))?.estimatedRating).toBe('3.50');
	});
});

describe('createMyPlayer', () => {
	const details = {
		first_name: 'Fern',
		last_name: 'Mock',
		birth_year: 1990,
		birth_month: 6,
		gender_division: 'womens'
	};

	/** A ninja error answer for POST me/player. */
	function answerPost(status: number, errors: unknown[] = []) {
		server.use(
			http.post(
				'*/api/v1/me/player',
				() => HttpResponse.json({ code: 'error', message: 'Error.', errors }, { status }),
				{ once: true }
			)
		);
	}

	it('posts {} and returns the created player from the hold', async () => {
		mockStore.holdSignup(FRESH, {
			birthYear: 1990,
			birthMonth: 6,
			genderDivision: 'womens',
			firstName: 'Fern',
			lastName: 'Mock',
			city: '',
			region: ''
		});
		await signInFresh();
		const result = await createMyPlayer({}, { api });
		expect(result).toEqual({
			kind: 'created',
			player: {
				code: mockStore.playerOfAccount(FRESH)?.code,
				displayName: 'Fern Mock',
				firstName: 'Fern',
				division: 'doubles_women',
				city: '',
				region: '',
				picture: null,
				birthYear: 1990,
				birthMonth: 6
			}
		});
		expect(calls).toEqual([{ call: 'POST /api/v1/me/player', body: {} }]);
	});

	it('posts the details it is given', async () => {
		await signInFresh();
		const result = await createMyPlayer(details, { api });
		expect(result.kind).toBe('created');
		expect(calls).toEqual([{ call: 'POST /api/v1/me/player', body: details }]);
	});

	it('returns the player an account has already (200), as created', async () => {
		await signIn(VERIFIED_EMAIL);
		expect(await createMyPlayer({}, { api })).toEqual({
			kind: 'created',
			player: await fetchMyPlayer({ api })
		});
	});

	it('is a conflict when an older backend answers 409', async () => {
		await signInFresh();
		answerPost(409);
		expect(await createMyPlayer({}, { api })).toEqual({ kind: 'conflict' });
	});

	it('needs details, with a message per field and no body. prefix, when they are missing', async () => {
		await signInFresh();
		expect(await createMyPlayer({}, { api })).toEqual({
			kind: 'needs-details',
			fields: {
				first_name: 'Enter your first name.',
				last_name: 'Enter your last name.',
				birth_year: 'Enter your birth year.',
				birth_month: 'Enter your birth month.',
				gender_division: 'Choose a gender.'
			}
		});
	});

	it('is invalid, not needs-details, for a 422 with no missing item', async () => {
		await signInFresh();
		expect(await createMyPlayer({ ...details, gender_division: 'other' }, { api })).toEqual({
			kind: 'invalid',
			fields: { gender_division: 'Choose one of the listed options.' }
		});
	});

	it('needs details when any item is missing, with every field message', async () => {
		await signInFresh();
		answerPost(422, [
			{ field: 'body.first_name', code: 'missing', message: 'Enter your first name.' },
			{ field: 'body.birth_year', code: 'min_value', message: 'Too early.' }
		]);
		expect(await createMyPlayer({}, { api })).toEqual({
			kind: 'needs-details',
			fields: { first_name: 'Enter your first name.', birth_year: 'Too early.' }
		});
	});

	it('is refused for the age refusal, and for every later create in the session', async () => {
		await signInFresh();
		const child = { ...details, birth_year: new Date().getFullYear() - 5 };
		expect(await createMyPlayer(child, { api })).toEqual({ kind: 'refused' });
		expect(await createMyPlayer(details, { api })).toEqual({ kind: 'refused' });
	});

	it('matches the backend refusal text', () => {
		expect(AGE_REFUSAL_MESSAGE).toBe("This birth year and month can't be used.");
	});

	it('is not refused for another birth month error', async () => {
		await signInFresh();
		answerPost(422, [{ field: 'body.birth_month', code: 'invalid', message: 'Something else.' }]);
		expect(await createMyPlayer(details, { api })).toEqual({
			kind: 'invalid',
			fields: { birth_month: 'Something else.' }
		});
	});

	it.each([404, 405])('throws a %i, so the app shows its error state', async (status) => {
		await signInFresh();
		server.use(
			http.post('*/api/v1/me/player', () => new HttpResponse(null, { status }), { once: true })
		);
		await expect(createMyPlayer({}, { api })).rejects.toMatchObject({ status });
	});

	it('throws a 401 when nobody is signed in', async () => {
		await expect(createMyPlayer({}, { api })).rejects.toMatchObject({
			kind: 'unauthenticated'
		});
	});

	it('throws a forbidden error for an unverified email (403)', async () => {
		await signInFresh();
		answerPost(403);
		await expect(createMyPlayer({}, { api })).rejects.toMatchObject({
			kind: 'forbidden',
			status: 403
		});
	});

	it('throws a server error for a 500', async () => {
		await signInFresh();
		answerPost(500);
		await expect(createMyPlayer({}, { api })).rejects.toMatchObject({ kind: 'server' });
	});

	it('throws a network error when there is no answer', async () => {
		await signInFresh();
		server.use(http.post('*/api/v1/me/player', () => HttpResponse.error(), { once: true }));
		await expect(createMyPlayer({}, { api })).rejects.toMatchObject({ kind: 'network' });
	});

	it('throws a server error for a created code that does not parse', async () => {
		await signInFresh();
		server.use(
			http.post(
				'*/api/v1/me/player',
				() =>
					HttpResponse.json(
						{ ...mockStore.myPlayerOut(mockStore.playerByCode(tamsin.code)!), code: '???' },
						{ status: 201 }
					),
				{ once: true }
			)
		);
		await expect(createMyPlayer({}, { api })).rejects.toMatchObject({ kind: 'server' });
	});
});

describe('myCode over these services', () => {
	const myCodeOver = () =>
		createMyCode({
			fetchMyPlayer: () => fetchMyPlayer({ api }),
			fetchMySignupDetails: () => fetchMySignupDetails({ api }),
			createMyPlayer: (body) => createMyPlayer(body, { api })
		});

	it('shows the error state when GET me/player answers 405, and does not post', async () => {
		await signIn(VERIFIED_EMAIL);
		server.use(
			http.get('*/api/v1/me/player', () => new HttpResponse(null, { status: 405 }), {
				once: true
			})
		);
		const mine = myCodeOver();
		await mine.load();
		expect(mine.status).toBe('error');
		expect(mine.code).toBeNull();
		expect(calls.map((c) => c.call)).toEqual(['GET /api/v1/me/player']);
	});

	it('asks for the details, without posting, when none wait', async () => {
		await signInFresh();
		const mine = myCodeOver();
		await mine.load();
		expect(mine.status).toBe('needs-details');
		expect(calls.map((c) => c.call)).toEqual([
			'GET /api/v1/me/player',
			'GET /api/v1/me/signup-details'
		]);
	});

	it('shows the waiting details, then confirms them with {}', async () => {
		await signIn(WAITING_EMAIL);
		const mine = myCodeOver();
		await mine.load();
		expect(mine.status).toBe('confirm-details');
		expect(mine.signupDetails?.firstName).toBe('Odile');
		await mine.confirmDetails();
		expect(mine.status).toBe('ready');
		expect(mine.displayName).toBe('Odile Varnum');
		expect(calls).toEqual([
			{ call: 'GET /api/v1/me/player', body: undefined },
			{ call: 'GET /api/v1/me/signup-details', body: undefined },
			// Read again just before the confirm, which sends only for the details on screen.
			{ call: 'GET /api/v1/me/signup-details', body: undefined },
			{ call: 'POST /api/v1/me/player', body: {} }
		]);
	});
});

describe('fetchRatings', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it('maps the ratings, in the format order, with reliability 0 to 100', async () => {
		const path = (newContacts: number, sameContacts: number, verifiedNeeded: number) => ({
			newContacts,
			sameContacts,
			verifiedNeeded,
			connectivityCapped: false,
			assumedMatch: { type: 'league', bestOf: 3, gameTarget: 11 }
		});
		const found = await fetchRatings(tamsin.code, { api });
		expect(calls.map((c) => c.call)).toEqual([`GET /api/v1/players/${tamsin.code}/ratings`]);
		expect(found).toEqual({
			demonstration: true,
			ratings: [
				{
					format: 'doubles',
					value: 3.41,
					reliability: 66,
					reliabilityLevel: 'reliable',
					established: true,
					demonstration: true,
					updatedAt: '2026-11-17T21:00:00Z',
					matchesPlayed: 213,
					lastPlayed: '2026-11-16',
					percentile: 64,
					reliabilityPath: path(0, 0, 0)
				},
				{
					format: 'mixed_doubles',
					value: 3.42,
					reliability: 65,
					reliabilityLevel: 'reliable',
					established: true,
					demonstration: true,
					updatedAt: '2026-11-17T21:00:00Z',
					matchesPlayed: 212,
					lastPlayed: '2026-11-02',
					percentile: null,
					reliabilityPath: path(0, 0, 0)
				},
				{
					format: 'doubles_women',
					value: 3.31,
					reliability: 40,
					reliabilityLevel: 'building',
					established: false,
					demonstration: true,
					updatedAt: '2026-11-17T21:00:00Z',
					matchesPlayed: 1,
					lastPlayed: '2026-11-16',
					percentile: null,
					reliabilityPath: path(8, 15, 3)
				}
			]
		});
	});

	it('is an empty list for a player with no ratings yet', async () => {
		expect(await fetchRatings(playerCode('kit'), { api })).toEqual({
			demonstration: true,
			ratings: []
		});
	});

	it.each([
		['an inactive account', () => playerCode('saul')],
		['an unknown code', () => 'P-AAAA-AAAA']
	])('is null for %s (404)', async (_, code) => {
		expect(await fetchRatings(code(), { api })).toBeNull();
	});

	it("shows another player's ratings, but only singles and doubles while their division is hidden", async () => {
		const bea = mockStore.playerByCode(playerCode('bea'));
		if (bea) bea.privacy.gender_division_visibility = 'private';
		const shown = await fetchRatings(playerCode('bea'), { api });
		expect(shown?.ratings.length).toBeGreaterThan(0);
		for (const rating of shown?.ratings ?? []) {
			expect(['singles', 'doubles']).toContain(rating.format);
		}
	});

	it('throws other failures', async () => {
		server.use(
			http.get(
				'*/api/v1/players/:code/ratings',
				() =>
					HttpResponse.json(
						{ code: 'server_error', message: 'Server error.', errors: [] },
						{ status: 500 }
					),
				{ once: true }
			)
		);
		await expect(fetchRatings(tamsin.code, { api })).rejects.toBeInstanceOf(AppError);
	});
});

describe('fetchPlayerProfile', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it("maps another player's profile, with the code the backend sent", async () => {
		const oren = PLAYERS.find((p) => p.key === 'oren') as (typeof PLAYERS)[number];
		const found = await fetchPlayerProfile(oren.code.toLowerCase(), { api });
		// The code goes as typed: the backend decides what it accepts.
		expect(calls.map((c) => c.call)).toEqual([`GET /api/v1/players/${oren.code.toLowerCase()}`]);
		expect(found).toEqual({
			code: oren.code,
			displayName: 'Oren Quill',
			city: 'Zorvale',
			region: 'Quenmarch',
			genderDivision: 'mens',
			age: shownAge(oren.birthYear, oren.birthMonth),
			picture: null
		});
	});

	it('keeps a null gender and age as null', async () => {
		const bea = PLAYERS.find((p) => p.key === 'bea') as (typeof PLAYERS)[number];
		const rosa = PLAYERS.find((p) => p.key === 'rosa') as (typeof PLAYERS)[number];
		// Bea hides her gender and Rosa hides both, in the fixtures.
		expect(await fetchPlayerProfile(bea.code, { api })).toMatchObject({
			genderDivision: null,
			age: shownAge(bea.birthYear, bea.birthMonth)
		});
		expect(await fetchPlayerProfile(rosa.code, { api })).toMatchObject({
			genderDivision: null,
			age: null
		});
	});

	it('loads a profile with no age from a backend that sends none, and never uses its band', async () => {
		server.use(
			http.get(
				'*/api/v1/players/:code',
				// As backend v0.1.3 and older answer: an age group and no `age`.
				() =>
					HttpResponse.json({
						code: tamsin.code,
						display_name: 'Tamsin Vale',
						city: null,
						region: null,
						home_club: null,
						gender_division: 'womens',
						age_group: '35+',
						picture: null
					}),
				{ once: true }
			)
		);
		expect(await fetchPlayerProfile(tamsin.code, { api })).toStrictEqual({
			code: tamsin.code,
			displayName: 'Tamsin Vale',
			city: null,
			region: null,
			genderDivision: 'womens',
			age: null,
			picture: null
		});
	});

	it('keeps a null city and region as null', async () => {
		server.use(
			http.get(
				'*/api/v1/players/:code',
				() =>
					HttpResponse.json({
						code: tamsin.code,
						display_name: 'Tamsin V.',
						city: null,
						region: null,
						gender_division: null,
						age: null,
						age_group: null
					}),
				{ once: true }
			)
		);
		expect(await fetchPlayerProfile(tamsin.code, { api })).toEqual({
			code: tamsin.code,
			displayName: 'Tamsin V.',
			city: null,
			region: null,
			genderDivision: null,
			age: null,
			picture: null
		});
	});

	it.each([
		['an inactive account', () => playerCode('saul')],
		['an unknown code', () => 'P-AAAA-AAAA'],
		['a malformed code', () => 'not-a-code']
	])('is null for %s (404)', async (_, code) => {
		expect(await fetchPlayerProfile(code(), { api })).toBeNull();
	});

	it('throws other failures', async () => {
		server.use(
			http.get(
				'*/api/v1/players/:code',
				() =>
					HttpResponse.json(
						{ code: 'server_error', message: 'Server error.', errors: [] },
						{ status: 500 }
					),
				{ once: true }
			)
		);
		await expect(fetchPlayerProfile(tamsin.code, { api })).rejects.toBeInstanceOf(AppError);
	});
});

describe('fetchRatingHistory', () => {
	beforeEach(() => signIn(VERIFIED_EMAIL));

	it('reads one page of 5, newest first, as the backend sent it', async () => {
		const page = await fetchRatingHistory(tamsin.code, 0, { api });
		expect(calls.map((c) => c.call)).toEqual([`GET /api/v1/players/${tamsin.code}/rating-history`]);
		expect(page?.count).toBe(15);
		expect(page?.items).toHaveLength(5);
		expect(page?.items[0]).toMatchObject({ format: 'doubles', kind: 'replay', value: 3.41 });
		expect(page?.items[1]).toMatchObject({ format: 'mixed_doubles', kind: 'replay', value: 3.42 });
		expect(page?.items[2]).toMatchObject({ format: 'doubles_women', kind: 'replay', value: 3.31 });
		expect(page?.items[3]).toEqual({
			format: 'mixed_doubles',
			kind: 'live_update',
			value: 3.42,
			reliability: 65,
			reliabilityLevel: 'reliable',
			established: true,
			demonstration: true,
			recordedAt: '2026-11-17T09:00:00Z',
			match: buildCode('match', 'ZZZ00000004'),
			delta: 0.04
		});
		expect(page?.items[4]).toMatchObject({ format: 'doubles', kind: 'live_update', value: 3.41 });
	});

	it('asks for the page at the offset it is given', async () => {
		let asked = '';
		server.use(
			http.get(
				'*/api/v1/players/:code/rating-history',
				({ request }) => {
					asked = new URL(request.url).search;
					return HttpResponse.json({ items: [], count: 8 });
				},
				{ once: true }
			)
		);
		expect(await fetchRatingHistory(tamsin.code, 5, { api })).toEqual({ items: [], count: 8 });
		expect(asked).toBe('?limit=5&offset=5');
	});

	it('is an empty page for a player with no history yet', async () => {
		expect(await fetchRatingHistory(playerCode('kit'), 0, { api })).toEqual({
			items: [],
			count: 0
		});
	});

	it.each([
		['an inactive account', () => playerCode('saul')],
		['an unknown code', () => 'P-AAAA-AAAA']
	])('is null for %s (404)', async (_, code) => {
		expect(await fetchRatingHistory(code(), 0, { api })).toBeNull();
	});

	it("shows another player's history, without the doubles categories while their division is hidden", async () => {
		const bea = mockStore.playerByCode(playerCode('bea'));
		if (bea) bea.privacy.gender_division_visibility = 'private';
		const page = await fetchRatingHistory(playerCode('bea'), 0, { api });
		expect(page).not.toBeNull();
		expect(page?.items.length).toBeGreaterThan(0);
		for (const item of page?.items ?? []) expect(['singles', 'doubles']).toContain(item.format);
	});

	it('throws other failures', async () => {
		server.use(
			http.get(
				'*/api/v1/players/:code/rating-history',
				() =>
					HttpResponse.json(
						{ code: 'server_error', message: 'Server error.', errors: [] },
						{ status: 500 }
					),
				{ once: true }
			)
		);
		await expect(fetchRatingHistory(tamsin.code, 0, { api })).rejects.toBeInstanceOf(AppError);
	});
});
