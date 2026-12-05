/**
 * Review round 1, F5: an Event change refused by the agreements hold read the memberships again,
 * as if the account had lost its membership. The hold says nothing about memberships.
 */
import { HttpResponse, http } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { session } from '#lib/features/auth/index.js';
import { createOrganizerEvent } from './services';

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

describe('an Event refused by the agreements hold', () => {
	it('does not read the memberships again when the hold refuses an Event', async () => {
		const reads = held();
		const api = createApi({ baseUrl: BASE });
		session.apply({ status: 'signed_in', email: 'organizer.held@example.com' });
		session.organizers = [MEMBERSHIP];
		await expect(
			createOrganizerEvent(
				{ name: 'Spring ladder', start_date: '2026-04-01', end_date: '2026-04-01' } as never,
				{ api }
			)
		).rejects.toMatchObject({ code: 'agreements_required' });
		expect(reads()).toBe(0);
		expect(session.organizers).toEqual([MEMBERSHIP]);
	});
});
