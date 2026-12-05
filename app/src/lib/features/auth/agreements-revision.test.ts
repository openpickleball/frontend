/**
 * Review round 1, F6: an accept reran the route loads, but a screen that loads its own data stayed
 * on the hold's message. When the hold refused a read, the accept bumps `revision`, so the layout
 * mounts the page again. When it refused only changes, nothing is mounted again, so what the
 * player typed stays.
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

async function heldThenAccepted(refuse: () => Promise<unknown>): Promise<void> {
	await refuse();
	await vi.waitFor(() => expect(agreements.status).toBe('held'));
	agreements.ticked = { privacy_policy: true };
	await agreements.accept();
	expect(agreements.status).toBe('clear');
}

describe('the page revision after an accept', () => {
	it('moves on when the hold refused a read', async () => {
		server.use(
			http.get(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(true))),
			http.post(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(false))),
			http.get(`${BASE}/api/v1/me/matches`, () => HttpResponse.json(HELD, { status: 403 }))
		);
		const api = createApi({ baseUrl: BASE });
		session.apply({ status: 'signed_in', email: 'revision.read@example.com' });
		const stop = watchAgreementsRequired(() => {}, { api });
		const before = agreements.revision;
		await heldThenAccepted(() => api.open.GET('/api/v1/me/matches'));
		stop();
		expect(agreements.revision).toBe(before + 1);
	});

	it('stays when the hold refused only a change', async () => {
		server.use(
			http.get(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(true))),
			http.post(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(false))),
			http.post(`${BASE}/api/v1/organizer/events`, () => HttpResponse.json(HELD, { status: 403 }))
		);
		const api = createApi({ baseUrl: BASE });
		session.apply({ status: 'signed_in', email: 'revision.change@example.com' });
		const stop = watchAgreementsRequired(() => {}, { api });
		const before = agreements.revision;
		await heldThenAccepted(() => api.open.POST('/api/v1/organizer/events', { body: {} as never }));
		stop();
		expect(agreements.revision).toBe(before);
	});
});
