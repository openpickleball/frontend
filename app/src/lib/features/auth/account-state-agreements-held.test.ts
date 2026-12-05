/**
 * Review round 1, F5: while the agreements hold refuses the API, a read of the organizer list
 * answered 403 `agreements_required`, and the account state wrote no memberships. A held organizer
 * lost Events and landed on the organizer area's not found page. The refusal says nothing about
 * memberships, so the list the app had is kept.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { loadAccountState } from './services';
import { session } from './session.svelte';

useMockApi();

const BASE = 'http://localhost';
const HELD = { code: 'agreements_required', message: 'x', errors: [] };
const MEMBERSHIP = {
	organizer: 'G-K7MQ-2RD4',
	name: 'Larkspur Paddle League',
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
} as const;

afterEach(() => session.reset());

function held(): () => number {
	let reads = 0;
	server.use(
		http.get(`${BASE}/api/v1/organizer/organizers`, () => {
			reads++;
			return HttpResponse.json(HELD, { status: 403 });
		}),
		http.post(`${BASE}/api/v1/organizer/events`, () => HttpResponse.json(HELD, { status: 403 })),
		http.get(`${BASE}/_allauth/browser/v1/account/authenticators`, () =>
			HttpResponse.json({ status: 200, data: [] })
		)
	);
	return () => reads;
}

describe('the organizer list during the agreements hold', () => {
	it('keeps the memberships the app had', async () => {
		held();
		const api = createApi({ baseUrl: BASE });
		session.apply({ status: 'signed_in', email: 'organizer.held@example.com' });
		session.organizers = [MEMBERSHIP];
		await loadAccountState({ api });
		expect(session.organizers).toEqual([MEMBERSHIP]);
	});
});
