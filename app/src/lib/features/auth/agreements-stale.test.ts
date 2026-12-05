/**
 * Review round 1, F3: the accept sent only the agreements on screen. When another one became
 * pending meanwhile, the backend refused the missing field with a 422 the notice could not place,
 * and the player saw the same general message on every try. The store reads the list again and
 * shows it, with every box unticked and a line saying the list changed.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '#lib/api/index.js';
import { AGREEMENTS_PRIVACY_EMAIL, MOCK_PASSWORD } from '#lib/mocks/fixtures.js';
import { cookieJarApi, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { agreements, watchAgreementsRequired } from './agreements.svelte';
import { session } from './session.svelte';

useMockApi();

let api: Api;
let stop: () => void;

beforeEach(() => {
	api = cookieJarApi();
	stop = watchAgreementsRequired(() => {}, { api });
});

afterEach(() => {
	stop();
	agreements.reset();
	session.reset();
});

describe('an accept refused for an agreement not on screen', () => {
	it('reads the list again and shows it unticked', async () => {
		expect(mockStore.login(AGREEMENTS_PRIVACY_EMAIL, MOCK_PASSWORD)).toBe('ok');
		session.apply({ status: 'signed_in', email: AGREEMENTS_PRIVACY_EMAIL });
		await api.open.GET('/api/v1/me/matches');
		await vi.waitFor(() => expect(agreements.status).toBe('held'));
		expect(agreements.pending).toEqual(['privacy_policy']);

		mockStore.moveAgreementVersion('terms_of_service');
		agreements.ticked = { privacy_policy: true };
		await agreements.accept();
		await vi.waitFor(() =>
			expect(agreements.pending).toEqual(['terms_of_service', 'privacy_policy'])
		);

		expect(agreements.status).toBe('held');
		expect(agreements.ticked).toEqual({});
		expect(agreements.failure).toBeNull();
		expect(agreements.listChanged).toBe(true);
	});
});
