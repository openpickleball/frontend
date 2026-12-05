/**
 * Review round 2, B2: the player accepted in another tab, so this tab's accept got a 422 naming
 * the other agreement, and the read that followed found nothing pending. The hold ended without
 * counting as an accept: no thanks, and focus fell to the page body. It ends like an accept.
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

function list(pending: boolean) {
	return {
		agreements: [
			{ agreement: 'terms_of_service', current_version: 3, accepted_version: 3, pending: false },
			{ agreement: 'privacy_policy', current_version: 8, accepted_version: 7, pending }
		]
	};
}

afterEach(() => {
	agreements.reset();
	session.reset();
});

describe('an accept refused because another tab accepted first', () => {
	it('ends the hold as an accept', async () => {
		let reads = 0;
		server.use(
			http.get(`${BASE}/api/v1/accounts/me/agreements`, () =>
				HttpResponse.json(list(++reads === 1))
			),
			http.post(`${BASE}/api/v1/accounts/me/agreements`, () =>
				HttpResponse.json(
					{
						code: 'validation_error',
						message: 'The request is not valid.',
						errors: [
							{
								field: 'body.accepted_terms',
								code: 'required',
								message: 'Accept the Terms of Service.'
							}
						]
					},
					{ status: 422 }
				)
			),
			http.get(`${BASE}/api/v1/me/matches`, () => HttpResponse.json(HELD, { status: 403 }))
		);
		const api = createApi({ baseUrl: BASE });
		session.apply({ status: 'signed_in', email: 'tab.b@example.com' });
		const onAccepted = vi.fn<() => void>();
		const stop = watchAgreementsRequired(onAccepted, { api });
		await api.open.GET('/api/v1/me/matches');
		await vi.waitFor(() => expect(agreements.status).toBe('held'));
		const before = agreements.accepted;
		agreements.ticked = { privacy_policy: true };
		await agreements.accept();
		stop();
		expect(agreements.status).toBe('clear');
		expect(agreements.accepted).toBe(before + 1);
		expect(onAccepted).toHaveBeenCalledOnce();
	});
});
