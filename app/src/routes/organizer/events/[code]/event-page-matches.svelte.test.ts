/**
 * The Event page's route puts the Matches section after the upload form, and asks for no matches
 * for a member without two-factor.
 */
import type { Component } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import EventRoute from './+page.svelte';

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
	const items = url.pathname === '/api/v1/organizer/events' ? [event] : [];
	return new Response(JSON.stringify({ items, count: items.length }), {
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
vi.mock('$app/navigation', () => ({
	invalidateAll: vi.fn(async () => {}),
	goto: vi.fn(),
	afterNavigate: vi.fn()
}));

const MEMBER: OrganizerMembership = {
	organizer: 'G-K7MQ-2RD4',
	name: 'Larkspur Paddle League',
	role: 'match_manager',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};
const MATCHES = 'GET /api/v1/organizer/events/E-SEED-0002/matches';
const UPLOADS = 'GET /api/v1/organizer/events/E-SEED-0002/results-files';
const open = () =>
	render(EventRoute as Component<{ params: { code: string } }>, {
		params: { code: 'E-SEED-0002' }
	});

beforeEach(() => {
	requests.length = 0;
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [MEMBER];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

it('shows the uploads, then the matches, after the upload form', async () => {
	await open();
	const section = page.getByRole('region', { name: 'Matches' });
	await expect.element(section.getByText('No matches yet')).toBeVisible();
	const upload = page.getByRole('button', { name: 'Upload results' }).element();
	const follows = upload.compareDocumentPosition(section.element());
	expect(follows & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	expect(requests).toContain(MATCHES);
	const uploads = page.getByRole('region', { name: 'Uploads' });
	await expect.element(uploads.getByText('No uploads yet')).toBeVisible();
	for (const [before, after] of [
		[upload, uploads.element()],
		[uploads.element(), section.element()]
	]) {
		const order = before.compareDocumentPosition(after);
		expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	}
});

it('asks for no matches without two-factor', async () => {
	session.mfaEnrolled = false;
	await open();
	await expect.element(page.getByRole('link', { name: 'Set up two-factor' })).toBeVisible();
	await expect.element(page.getByRole('region', { name: 'Matches' })).not.toBeInTheDocument();
	expect(requests).not.toContain(MATCHES);
	expect(requests).not.toContain(UPLOADS);
});
