/**
 * `takeMembership` (frontend#517): a rename, a change of your own role and an accepted invite each
 * answer with the membership as it is now. It goes into the list at once, and an older read of the
 * list that is still out never overwrites it. Made-up organizers only.
 */
import { HttpResponse, delay, http } from 'msw';
import { afterEach, describe, expect, it } from 'vitest';
import { createApi } from '#lib/api/index.js';
import { server, useMockApi } from '#lib/mocks/node.js';
import { loadAccountState, takeMembership } from './services';
import { session, type OrganizerMembership } from './session.svelte';

useMockApi();

const BASE = 'http://localhost';
const membership = (organizer: string, name: string): OrganizerMembership => ({
	organizer,
	name,
	role: 'admin',
	verified: false,
	verification_requested: false,
	in_trial: false,
	trial: null
});
const first = membership('G-AAAA-0001', 'Mallowfen Paddle Crew');
const second = membership('G-BBBB-0002', 'Thistle Bay Social');

afterEach(() => session.reset());

describe('takeMembership', () => {
	it('puts a changed one in its place, and adds a new one by OPEN Code, as the backend lists them', () => {
		session.apply({ status: 'signed_in', email: 'captain@example.com' });
		session.organizers = [first, second];
		takeMembership({ ...first, name: 'Mallowfen Open Play' });
		expect(session.organizers.map((m) => m.name)).toEqual([
			'Mallowfen Open Play',
			'Thistle Bay Social'
		]);
		takeMembership(membership('G-ABAB-0003', 'Brackenmoor Ladder'));
		expect(session.organizers.map((m) => m.organizer)).toEqual([
			'G-AAAA-0001',
			'G-ABAB-0003',
			'G-BBBB-0002'
		]);
	});

	it('is not overwritten by a read that started before it', async () => {
		server.use(
			http.get(`${BASE}/api/v1/organizer/organizers`, async () => {
				await delay(30);
				return HttpResponse.json([first]);
			}),
			http.get(`${BASE}/_allauth/browser/v1/account/authenticators`, () =>
				HttpResponse.json({ status: 200, data: [] })
			)
		);
		session.apply({ status: 'signed_in', email: 'captain@example.com' });
		session.organizers = [first];
		const loading = loadAccountState({ api: createApi({ baseUrl: BASE }) });
		takeMembership({ ...first, name: 'Mallowfen Open Play' });
		await loading;
		expect(session.organizers.map((m) => m.name)).toEqual(['Mallowfen Open Play']);
	});
});
