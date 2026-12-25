/**
 * The Event page's route puts the Matches section before the upload form and the Uploads after it,
 * and asks for neither for a member without two-factor.
 */
import type { Component } from 'svelte';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import EventRoute from './+page.svelte';

/** One match row that would be recorded, with made-up players. */
const CSV = [
	'matchType,scoreType,event,date,playerA1,playerA1Id,playerA2,playerA2Id,playerB1,playerB1Id,playerB2,playerB2Id,teamAGame1,teamBGame1,teamAGame2,teamBGame2,teamAGame3,teamBGame3,teamAGame4,teamBGame4,teamAGame5,teamBGame5',
	'S,RALLY,,2026-10-10,Pat Example,P-1,,,Mo Example,P-2,,,11,7,,,,,,,,'
].join('\n');
const PREVIEWED = {
	error: null,
	recorded: 1,
	duplicates: 0,
	failed: 0,
	rows: [{ row: 2, sequence: 1, result: 'recorded', match: null, issues: [], warnings: [] }]
};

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
	if (url.pathname.endsWith('/preview')) return Response.json(PREVIEWED);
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
		api: createApi({
			fetch: (input, init) => fakeFetch(input, init),
			getCookies: () => 'csrftoken=made-up-token'
		})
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
const PREVIEW = `${UPLOADS.replace('GET', 'POST')}/preview`;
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

it('shows the matches, then the upload form, then the uploads', async () => {
	await open();
	const section = page.getByRole('region', { name: 'Matches' });
	await expect.element(section.getByText('No matches yet')).toBeVisible();
	const upload = page.getByRole('button', { name: 'Check the file' }).element();
	expect(requests).toContain(MATCHES);
	const uploads = page.getByRole('region', { name: 'Uploads' });
	await expect.element(uploads.getByText('No uploads yet')).toBeVisible();
	for (const [before, after] of [
		[section.element(), upload],
		[upload, uploads.element()]
	]) {
		const order = before.compareDocumentPosition(after);
		expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	}
});

it('makes the matches and the uploads again after a review, freshly read', async () => {
	await open();
	await expect.element(page.getByText('No uploads yet')).toBeVisible();
	await expect.element(page.getByText('No matches yet')).toBeVisible();
	await page
		.getByLabelText('CSV file')
		.upload(new File([CSV], 'results.csv', { type: 'text/csv' }));
	const before = requests.length;
	await page.getByRole('button', { name: 'Check the file' }).click();
	await expect.element(page.getByRole('region', { name: 'Check your matches' })).toBeVisible();
	for (const name of ['Matches', 'Upload results', 'Uploads']) {
		await expect.element(page.getByRole('region', { name, exact: true })).not.toBeInTheDocument();
	}
	await page.getByRole('button', { name: 'Cancel' }).click();
	await expect.element(page.getByText('No uploads yet')).toBeVisible();
	await expect.element(page.getByText('No matches yet')).toBeVisible();
	expect(requests.slice(before)).toEqual([PREVIEW, MATCHES, UPLOADS]);
});

it('asks for no matches without two-factor', async () => {
	session.mfaEnrolled = false;
	await open();
	await expect.element(page.getByRole('link', { name: 'Set up two-factor' })).toBeVisible();
	await expect.element(page.getByRole('region', { name: 'Matches' })).not.toBeInTheDocument();
	expect(requests).not.toContain(MATCHES);
	expect(requests).not.toContain(UPLOADS);
});
