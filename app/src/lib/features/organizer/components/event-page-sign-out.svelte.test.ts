/**
 * The Event page's effect read `session.email` through the lookup, so a sign-out ran
 * the lookup again: a new `GET organizer/events` went out for an account that is gone. With the
 * real service, a sign-out must send no further request.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session } from '#lib/features/auth/index.js';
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
	const body = url.pathname === '/api/v1/organizer/events' ? { items: [event], count: 1 } : {};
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

const eventReads = () => requests.filter((r) => r.startsWith('GET /api/v1/organizer/events'));

it('sends no further Event lookup after a sign-out', async () => {
	await render(EventPage, { code: 'E-SEED-0002' });
	await expect
		.element(page.getByRole('heading', { level: 1 }))
		.toHaveTextContent('Larkspur Fall Classic');
	expect(eventReads()).toHaveLength(1);
	session.apply({ status: 'signed_out' });
	await new Promise((resolve) => setTimeout(resolve, 300));
	expect(eventReads()).toHaveLength(1);
});
