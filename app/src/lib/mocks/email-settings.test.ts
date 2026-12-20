/**
 * The mock's two email settings on `me/player` (backend#303, backend#58): on for every player, at
 * any age, changed only by a JSON boolean, and nothing changes on a 422. Made-up details.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, unwrap } from '../api';
import { MINOR_PLAYER, MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const KEYS = ['recorded_match_emails', 'rating_change_emails'] as const;

async function signedIn(email: string) {
	const api = cookieJarApi();
	await api.initCsrf();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(login.response.status).toBe(200);
	const read = async () => {
		const own = await unwrap(api.open.GET('/api/v1/me/player'));
		return {
			recorded_match_emails: own.recorded_match_emails,
			rating_change_emails: own.rating_change_emails,
			city: own.city
		};
	};
	const save = (body: Record<string, unknown>) =>
		api.open.PATCH('/api/v1/me/player', { body: body as never });
	return { read, save };
}

/** The names the mock state keeps them under. */
const STORED = {
	recorded_match_emails: 'recordedMatchEmails',
	rating_change_emails: 'ratingChangeEmails'
} as const;

describe.each(KEYS)('%s', (key) => {
	const other = KEYS.find((k) => k !== key) as (typeof KEYS)[number];

	it.each([
		['an adult', VERIFIED_EMAIL],
		['a player aged 13 to 17', MINOR_PLAYER.accountEmail as string]
	])('is on for %s, who turns it off and on without changing the other', async (_, email) => {
		const { read, save } = await signedIn(email);
		expect(await read()).toMatchObject({ [key]: true, [other]: true });
		const off = await save({ [key]: false });
		expect(off.response.status).toBe(200);
		expect(off.data).toMatchObject({ [key]: false, [other]: true });
		expect(await read()).toMatchObject({ [key]: false, [other]: true });
		const on = await save({ [key]: true });
		expect(on.data).toMatchObject({ [key]: true, [other]: true });
	});

	it.each([['false'], [0], [1], [[]], [{}]])(
		'refuses %j with a 422, and changes nothing',
		async (value) => {
			const { read, save } = await signedIn(VERIFIED_EMAIL);
			const before = await read();
			const refused = await save({ [key]: value, [other]: false, city: 'Othertown' });
			expect(refused.response.status).toBe(422);
			expect(refused.error).toMatchObject({
				errors: [{ field: `body.${key}`, code: 'bool_type' }]
			});
			expect(await read()).toEqual(before);
		}
	);

	it('refuses null with "Choose on or off.", and stays off', async () => {
		const { read, save } = await signedIn(VERIFIED_EMAIL);
		await save({ [key]: false });
		const before = await read();
		const refused = await save({ [key]: null, city: 'Othertown' });
		expect(refused.response.status).toBe(422);
		expect(refused.error).toMatchObject({
			errors: [{ field: `body.${key}`, message: 'Choose on or off.' }]
		});
		expect(await read()).toEqual(before);
	});

	it('does not change when a privacy setting sent with it is refused', async () => {
		const { read, save } = await signedIn(MINOR_PLAYER.accountEmail as string);
		const refused = await save({ [key]: false, privacy: { search_visibility: 'signed_in' } });
		expect(refused.response.status).toBe(422);
		expect(await read()).toMatchObject({ [key]: true });
	});

	it('is kept in a saved snapshot, and is on in an older one without it', async () => {
		const { read, save } = await signedIn(VERIFIED_EMAIL);
		const older = JSON.stringify(mockStore.state);
		for (const stored of Object.values(STORED)) expect(older).not.toContain(stored);
		await save({ [key]: false });
		const newer = JSON.stringify(mockStore.state);
		expect(newer).toContain(`"${STORED[key]}":false`);
		expect(mockStore.restore(older)).toBe(true);
		expect(await read()).toMatchObject({ [key]: true });
		expect(mockStore.restore(newer)).toBe(true);
		expect(await read()).toMatchObject({ [key]: false });
	});
});
