/**
 * Review round 2, B3: a 422 naming an agreement field the app does not know, with a list that
 * had not changed, said "The list changed" and kept the boxes ticked, on every try. It says the
 * accept failed instead, keeps the boxes, and reads no more than once per try.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { agreements, watchAgreementsRequired } from './agreements.svelte';
import { session } from './session.svelte';

useMockApi();

const BASE = 'http://localhost';
const HELD = { code: 'agreements_required', message: 'x', errors: [] };
const LIST = {
	agreements: [
		{ agreement: 'terms_of_service', current_version: 3, accepted_version: 3, pending: false },
		{ agreement: 'privacy_policy', current_version: 8, accepted_version: 7, pending: true }
	]
};

afterEach(() => {
	agreements.reset();
	session.reset();
});

describe('an accept refused on an agreement field the app does not know', () => {
	it('says it failed, keeps the ticks, and does not loop', async () => {
		let reads = 0;
		server.use(
			http.get(`${BASE}/api/v1/accounts/me/agreements`, () => {
				reads++;
				return HttpResponse.json(LIST);
			}),
			http.post(`${BASE}/api/v1/accounts/me/agreements`, () =>
				HttpResponse.json(
					{
						code: 'validation_error',
						message: 'The request is not valid.',
						errors: [{ field: 'body.accepted_rules', code: 'required', message: 'x' }]
					},
					{ status: 422 }
				)
			),
			http.get(`${BASE}/api/v1/me/matches`, () => HttpResponse.json(HELD, { status: 403 }))
		);
		const api = createApi({ baseUrl: BASE });
		session.apply({ status: 'signed_in', email: 'unknown.field@example.com' });
		const stop = watchAgreementsRequired(() => {}, { api });
		await api.open.GET('/api/v1/me/matches');
		await vi.waitFor(() => expect(agreements.status).toBe('held'));
		agreements.ticked = { privacy_policy: true };
		await agreements.accept();
		await agreements.accept();
		stop();
		expect(agreements.status).toBe('held');
		expect(agreements.listChanged).toBe(false);
		expect(agreements.failure).not.toBeNull();
		expect(agreements.ticked).toEqual({ privacy_policy: true });
		expect(reads).toBeLessThanOrEqual(3);
	});
});
