/**
 * Defect: with Organize open, a clubs read in the background that failed twice was taken for a club
 * admin with no clubs, and the page went away (frontend#518). Made-up names only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { loadAccountState, session } from '#lib/features/auth/index.js';
import { load } from './+page';
import Page from './+page.svelte';

const CLUB = { club: 'C-TEST-0001', name: 'Osier Lane Club', city: 'Fenwater', region: '' };
const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), {
		status,
		headers: { 'Content-Type': 'application/json' }
	});
const state = { clubs: () => json({}, 500), reads: 0, organizerReads: 0 };

/** The backend for this test: signed in, a member of no organizer. */
const fakeFetch: typeof fetch = async (input, init) => {
	const path = new URL(new Request(input, init).url).pathname;
	if (path === '/api/v1/organizer/organizers') {
		state.organizerReads += 1;
		return json([]);
	}
	if (path === '/api/v1/clubs') {
		state.reads += 1;
		return state.clubs();
	}
	if (path.endsWith('/auth/session')) {
		return json({ status: 200, data: { user: { email: 'caretaker@example.com' } }, meta: {} });
	}
	if (path.endsWith('/account/authenticators')) return json({ status: 200, data: [] });
	return json({ status: 200, data: {} });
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
const outcomes: unknown[] = [];
vi.mock('$app/navigation', () => ({
	invalidateAll: vi.fn(async () => {
		try {
			outcomes.push(await load({ url: new URL('http://localhost/organizer') } as never));
		} catch (thrown) {
			outcomes.push(thrown);
		}
	}),
	goto: vi.fn()
}));

beforeEach(() => {
	outcomes.length = 0;
	state.reads = 0;
	state.organizerReads = 0;
	state.clubs = () => json({}, 500);
	vi.mocked(invalidateAll).mockClear();
	session.apply({ status: 'signed_in', email: 'caretaker@example.com' });
	session.organizers = [];
	session.mfaEnrolled = false;
});
afterEach(() => session.reset());

const show = () => render(Page, { data: { page: 1 }, params: {} } as never);
const settled = () => new Promise((resolve) => setTimeout(resolve, 300));

it('keeps the page and its clubs through reads that fail, and says so', async () => {
	session.clubs = [CLUB];
	const screen = await show();
	await loadAccountState();
	await settled();
	await loadAccountState();
	await settled();
	expect(outcomes).toEqual([]);
	const clubs = screen.getByRole('region', { name: 'Clubs' });
	await expect.element(clubs.getByText("We couldn't load your clubs.")).toBeVisible();
	await expect.element(clubs.getByRole('link', { name: /^Osier Lane Club/ })).toBeVisible();
});

it('reads only the clubs with Try again, and shows them', async () => {
	session.clubsFailed = true;
	const screen = await show();
	state.clubs = () => json([CLUB]);
	const clubs = screen.getByRole('region', { name: 'Clubs' });
	await clubs.getByRole('button', { name: 'Try again' }).click();
	await expect.element(clubs.getByRole('link', { name: /^Osier Lane Club/ })).toBeVisible();
	expect([state.reads, state.organizerReads]).toEqual([1, 0]);
	expect(outcomes).toEqual([]);
});
