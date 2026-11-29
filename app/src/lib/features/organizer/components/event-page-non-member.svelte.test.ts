/**
 * Event page: After another account signed in on this device, the page looked the
 * Event up as soon as that account's memberships were known, even when they were empty. A
 * non-member then sent `GET organizer/events` and read organizer wording before the route
 * answered not found. A non-member must send no organizer request and see no such wording.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
import { EVENT_NOT_FOUND } from '../copy.js';
import EventPage from './event-page.svelte';

const requests: string[] = [];

const fakeFetch: typeof fetch = async (input, init) => {
	const request = new Request(input, init);
	const url = new URL(request.url);
	requests.push(`${request.method} ${url.pathname}`);
	const event = {
		code: 'E-SEED-0002',
		name: 'Larkspur Fall Classic',
		kind: 'tournament',
		organizer: 'G-K7MQ-2RD4',
		club: null,
		start_date: '2026-10-10',
		end_date: '2026-10-11'
	};
	// The organizer list answers by account: a non-member has no Events.
	const member = session.email === 'manager@example.com';
	const body =
		url.pathname === '/api/v1/organizer/events'
			? { items: member ? [event] : [], count: member ? 1 : 0 }
			: {};
	return new Response(JSON.stringify(body), {
		status: 200,
		headers: { 'Content-Type': 'application/json' }
	});
};

vi.mock('#lib/api/index.js', async (importOriginal) => {
	const actual = await importOriginal<Record<string, unknown>>();
	const createApi = actual.createApi as (options: {
		fetch: typeof fetch;
		getCookies: () => string;
	}) => unknown;
	return {
		...actual,
		api: createApi({ fetch: (input, init) => fakeFetch(input, init), getCookies: () => '' })
	};
});
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), afterNavigate: vi.fn() }));

beforeEach(() => {
	requests.length = 0;
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [
		{
			organizer: 'G-K7MQ-2RD4',
			name: 'Larkspur Paddle League',
			role: 'match_manager',
			verified: true,
			verification_requested: false,
			in_trial: false,
			trial: null
		}
	];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('sends no Event lookup and shows no organizer wording for a non-member who signs in', async () => {
	await render(EventPage, { code: 'E-SEED-0002' });
	await expect
		.element(page.getByRole('heading', { level: 1 }))
		.toHaveTextContent('Larkspur Fall Classic');
	expect(requests.filter((r) => r.startsWith('GET /api/v1/organizer/'))).toHaveLength(1);

	session.apply({ status: 'signed_in', email: 'player@example.com' });
	session.organizers = [];
	await new Promise((resolve) => setTimeout(resolve, 300));
	expect(requests.filter((r) => r.startsWith('GET /api/v1/organizer/'))).toHaveLength(1);
	await expect.element(page.getByText(EVENT_NOT_FOUND)).not.toBeInTheDocument();
	await expect.element(page.getByText(/organizer/i)).not.toBeInTheDocument();
});
