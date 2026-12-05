/**
 * Review round 1, F2: the boxes were kept for the whole session, so a new hold, a list that
 * changed during the accept, or another account showed a box already ticked. A box is ticked only
 * by the player, for the list on screen. Ticks survive only a failed accept of the same list.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Api } from '#lib/api/index.js';
import {
	AGREEMENTS_BOTH_EMAIL,
	AGREEMENTS_PRIVACY_EMAIL,
	MOCK_PASSWORD
} from '#lib/mocks/fixtures.js';
import { cookieJarApi, server, useMockApi } from '#lib/mocks/node.js';
import { mockStore } from '#lib/mocks/store.js';
import { agreements, watchAgreementsRequired } from './agreements.svelte';
import { session } from './session.svelte';

useMockApi();

const AGREEMENTS_PATH = '*/api/v1/accounts/me/agreements';

let api: Api;
let stop: () => void;

async function held(email: string): Promise<void> {
	expect(mockStore.login(email, MOCK_PASSWORD)).toBe('ok');
	session.apply({ status: 'signed_in', email });
	await api.open.GET('/api/v1/me/matches');
	await vi.waitFor(() => expect(agreements.status).toBe('held'));
}

beforeEach(() => {
	api = cookieJarApi();
	stop = watchAgreementsRequired(() => {}, { api });
});

afterEach(() => {
	stop();
	agreements.reset();
	session.reset();
});

describe('the ticked boxes', () => {
	it('start unticked on a new hold after an accept', async () => {
		await held(AGREEMENTS_PRIVACY_EMAIL);
		agreements.ticked = { privacy_policy: true };
		await agreements.accept();
		expect(agreements.status).toBe('clear');
		mockStore.moveAgreementVersion('privacy_policy');
		await api.open.GET('/api/v1/me/matches');
		await vi.waitFor(() => expect(agreements.status).toBe('held'));
		expect(agreements.ticked).toEqual({});
	});

	it('are cleared when the list changed during the accept', async () => {
		await held(AGREEMENTS_PRIVACY_EMAIL);
		agreements.ticked = { privacy_policy: true };
		server.use(
			http.post(AGREEMENTS_PATH, () =>
				HttpResponse.json({
					agreements: [
						{
							agreement: 'terms_of_service',
							current_version: 4,
							accepted_version: 3,
							pending: true
						},
						{ agreement: 'privacy_policy', current_version: 9, accepted_version: 8, pending: true }
					]
				})
			)
		);
		await agreements.accept();
		expect(agreements.status).toBe('held');
		expect(agreements.ticked).toEqual({});
	});

	it('stay ticked after a failed accept of the same list', async () => {
		await held(AGREEMENTS_BOTH_EMAIL);
		agreements.ticked = { terms_of_service: true, privacy_policy: true };
		server.use(http.post(AGREEMENTS_PATH, () => HttpResponse.json({}, { status: 500 })));
		await agreements.accept();
		expect(agreements.failure).not.toBeNull();
		expect(agreements.ticked).toEqual({ terms_of_service: true, privacy_policy: true });
	});

	it('are cleared by a reset', async () => {
		await held(AGREEMENTS_BOTH_EMAIL);
		agreements.ticked = { terms_of_service: true };
		agreements.reset();
		expect(agreements.ticked).toEqual({});
	});
});
