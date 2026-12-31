/**
 * The mock's `update_privacy` refuses what the backend refuses (backend ADR 0097,
 * `_WIDEN_FROM_18_MESSAGES`): widening player search, city and region, gender or
 * rankings to signed-in players while the player is 13 to 17, each with its fixed message on that
 * field. Narrowing and the stored value are accepted. A retired setting is an unknown key.
 * Made-up details.
 */
import { describe, expect, it } from 'vitest';
import { allauthParams, unwrap } from '../api';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from './fixtures';
import { cookieJarApi, useMockApi } from './node';
import { mockStore } from './store';

useMockApi();

const TEEN = 'teen.mock@example.com';

async function signedIn(email: string) {
	const api = cookieJarApi();
	await api.initCsrf();
	const login = await api.allauth.POST('/_allauth/{client}/v1/auth/login', {
		params: allauthParams,
		body: { email, password: MOCK_PASSWORD }
	});
	expect(login.response.status).toBe(200);
	return api;
}

/** A signed-in player aged 15, made with the details form's body. */
async function teen() {
	mockStore.state.accounts.push({
		email: TEEN,
		password: MOCK_PASSWORD,
		verified: true,
		active: true
	});
	const api = await signedIn(TEEN);
	await unwrap(
		api.open.POST('/api/v1/me/player', {
			body: {
				first_name: 'Wren',
				last_name: 'Mock',
				birth_year: new Date().getFullYear() - 15,
				birth_month: 1,
				gender_division: 'womens'
			}
		})
	);
	return api;
}

const LOCKS = [
	['search_visibility', 'You can be found in player search only from age 18.'],
	[
		'city_region_visibility',
		'Your city and region can be shown to other players only from age 18.'
	],
	['ranking_visibility', 'You can appear in rankings only from age 18.'],
	['gender_division_visibility', 'Your gender can be shown to other players only from age 18.'],
	['club_visibility', 'Your clubs can be shown to other players only from age 18.'],
	['picture_visibility', 'Your profile picture can be shown to other players only from age 18.']
] as const;

describe('a player aged 13 to 17', () => {
	it.each(LOCKS)('may not widen %s, and keeps it private', async (field, message) => {
		const api = await teen();
		const refused = await api.open.PATCH('/api/v1/me/player', {
			body: { privacy: { [field]: 'signed_in' } }
		});
		expect(refused.response.status).toBe(422);
		expect(refused.error?.errors).toEqual([
			{ field: `body.privacy.${field}`, code: 'invalid', message }
		]);
		const stored = await unwrap(api.open.GET('/api/v1/me/player'));
		expect(stored.privacy[field]).toBe('private');
		const same = await unwrap(
			api.open.PATCH('/api/v1/me/player', { body: { privacy: { [field]: 'private' } } })
		);
		expect(same.privacy[field]).toBe('private');
	});
});

describe('an adult', () => {
	it.each(LOCKS)('may narrow and widen %s', async (field) => {
		const api = await signedIn(VERIFIED_EMAIL);
		const narrowed = await unwrap(
			api.open.PATCH('/api/v1/me/player', { body: { privacy: { [field]: 'private' } } })
		);
		expect(narrowed.privacy[field]).toBe('private');
		const widened = await unwrap(
			api.open.PATCH('/api/v1/me/player', { body: { privacy: { [field]: 'signed_in' } } })
		);
		expect(widened.privacy[field]).toBe('signed_in');
	});

	it.each(['match_history_visibility', 'rating_history_visibility', 'rating_visibility'])(
		'gets a 422 for the retired %s, an unknown key',
		async (field) => {
			const api = await signedIn(VERIFIED_EMAIL);
			const before = await unwrap(api.open.GET('/api/v1/me/player'));
			const refused = await api.open.PATCH('/api/v1/me/player', {
				body: { privacy: { [field]: 'private' } } as never
			});
			expect(refused.response.status).toBe(422);
			expect(refused.error?.errors).toEqual([
				{
					field: `body.privacy.${field}`,
					code: 'extra_forbidden',
					message: 'Extra inputs are not permitted'
				}
			]);
			expect(await unwrap(api.open.GET('/api/v1/me/player'))).toEqual(before);
			expect(Object.keys(before.privacy)).not.toContain(field);
		}
	);
});
