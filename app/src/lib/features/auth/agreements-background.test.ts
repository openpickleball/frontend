/**
 * Review round 2, B1: every refused read counted as one the page made, the layout's own background
 * reads (notifications, Needs you) too, so nearly every accept mounted the page again and lost
 * what the player had typed. Reads the caller names as background ones do not count.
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

describe('a hold that refused only background reads', () => {
	it('does not move the page revision', async () => {
		server.use(
			http.get(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(true))),
			http.post(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(false))),
			http.get(`${BASE}/api/v1/me/notifications`, () => HttpResponse.json(HELD, { status: 403 }))
		);
		const api = createApi({ baseUrl: BASE });
		session.apply({ status: 'signed_in', email: 'background.read@example.com' });
		const stop = watchAgreementsRequired(() => {}, {
			api,
			background: ['/api/v1/me/notifications']
		});
		const before = agreements.revision;
		await api.open.GET('/api/v1/me/notifications', {
			params: { query: { limit: 20, offset: 0 } }
		});
		await vi.waitFor(() => expect(agreements.status).toBe('held'));
		agreements.ticked = { privacy_policy: true };
		await agreements.accept();
		stop();
		expect(agreements.status).toBe('clear');
		expect(agreements.revision).toBe(before);
	});
});

describe('a background read named with its query', () => {
	async function refuse(show: ('needs-you' | 'waiting' | 'disputed')[]): Promise<number> {
		server.use(
			http.get(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(true))),
			http.post(`${BASE}/api/v1/accounts/me/agreements`, () => HttpResponse.json(list(false))),
			http.get(`${BASE}/api/v1/me/matches`, () => HttpResponse.json(HELD, { status: 403 }))
		);
		const api = createApi({ baseUrl: BASE });
		session.apply({ status: 'signed_in', email: 'background.query@example.com' });
		const stop = watchAgreementsRequired(() => {}, {
			api,
			background: ['/api/v1/me/matches?show=needs-you']
		});
		const before = agreements.revision;
		await api.open.GET('/api/v1/me/matches', {
			params: { query: { show, limit: 100, offset: 0 } }
		});
		await vi.waitFor(() => expect(agreements.status).toBe('held'));
		agreements.ticked = { privacy_policy: true };
		await agreements.accept();
		stop();
		expect(agreements.status).toBe('clear');
		return agreements.revision - before;
	}

	it("counts Needs you's read of show=needs-you as background, whatever its paging", async () => {
		expect(await refuse(['needs-you'])).toBe(0);
	});

	it("counts the page's own read of the same path with other states as the page's", async () => {
		expect(await refuse(['needs-you', 'waiting'])).toBe(1);
		agreements.reset();
		expect(await refuse(['disputed'])).toBe(1);
	});
});
