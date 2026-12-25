/**
 * The organizer upload pages (the Event page and the report page) on the account's memberships.
 *
 * Each describe block is one starting state: its own account, memberships and mock answers. A
 * failed read of the memberships (empty, and marked to be read again) is not the member leaving,
 * so the page keeps its form. A read that succeeds and finds none takes the page away. Once the
 * account changes or leaves, the page holds nothing, and a failed read runs the load again.
 *
 * Each block drops what an earlier block left in module state before it starts: the memberships
 * kept after a failed read and the Event's kept matches. Both are dropped when an account leaves,
 * as in the app.
 */
import type { Component } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { invalidateAll } from '$app/navigation';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import EventRoute from './events/[code]/+page.svelte';
import ReportRoute from './results-files/[code]/+page.svelte';
import { membershipAs, NEVER_ANSWERS, signInAs } from './upload-pages-testing.js';

/** The reads the mocked api answers with. Each block sets them in its beforeEach. */
const reads: { answer: typeof fetch; cookies: string } = {
	answer: NEVER_ANSWERS,
	cookies: ''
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
			fetch: (input, init) => reads.answer(input, init),
			getCookies: () => reads.cookies
		})
	};
});
vi.mock('$app/navigation', () => ({
	invalidateAll: vi.fn(async () => {}),
	goto: vi.fn(),
	afterNavigate: vi.fn()
}));

const uploads: string[] = [];

/** The Event list answers; an upload and a report read never do. */
const eventListAnswers: typeof fetch = async (input, init) => {
	const request = new Request(input, init);
	const url = new URL(request.url);
	if (url.pathname === '/api/v1/organizer/events') {
		const event = {
			code: 'E-SEED-0002',
			name: 'Larkspur Fall Classic',
			kind: 'tournament',
			organizer: 'G-K7MQ-2RD4',
			club: null,
			start_date: '2026-10-10',
			end_date: '2026-10-11'
		};
		return new Response(JSON.stringify({ items: [event], count: 1 }), {
			status: 200,
			headers: { 'Content-Type': 'application/json' }
		});
	}
	if (request.method === 'POST') uploads.push(url.pathname);
	return NEVER_ANSWERS(input, init);
};

/** What a failed read leaves, as `readAccountState` writes it. */
function failRead() {
	session.organizers = [];
	session.organizersFailed = true;
}

/**
 * Drops the module state an earlier block kept. A sign out from a signed-in account runs the
 * leave listeners, which clear the memberships kept after a failed read and the kept matches.
 */
function leaveEarlierAccount() {
	session.apply({ status: 'signed_in', email: 'earlier@example.com' });
	session.apply({ status: 'signed_out' });
	session.reset();
}

/** The starting state of one block: a fresh mock, no earlier state, and a signed-in account. */
function start(
	email: string,
	organizers: OrganizerMembership[] | null,
	{ answer = NEVER_ANSWERS, cookies = '' }: { answer?: typeof fetch; cookies?: string } = {}
) {
	reads.answer = answer;
	reads.cookies = cookies;
	vi.mocked(invalidateAll).mockClear();
	leaveEarlierAccount();
	signInAs(email, organizers);
}

afterEach(() => session.reset());

describe('the upload page route on a failed memberships read', () => {
	beforeEach(() => {
		uploads.length = 0;
		start('manager@example.com', [membershipAs('match_manager')], {
			answer: eventListAnswers,
			cookies: 'csrftoken=made-up-token'
		});
	});

	it('keeps the form with an upload on its way, and does not run the load again', async () => {
		await render(EventRoute as Component<{ params: { code: string } }>, {
			params: { code: 'E-SEED-0002' }
		});
		await expect
			.element(page.getByRole('heading', { level: 1 }))
			.toHaveTextContent('Larkspur Fall Classic');
		await page
			.getByLabelText('CSV file')
			.upload(new File(['matchType,scoreType\nS,RALLY'], 'results.csv', { type: 'text/csv' }));
		await page.getByRole('button', { name: 'Check the file' }).click();
		await vi.waitFor(() => expect(uploads).toHaveLength(1));

		failRead();
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(invalidateAll).not.toHaveBeenCalled();
		await expect.element(page.getByText('Not Found')).not.toBeInTheDocument();
	});

	it('still runs the load again when a read succeeds and finds no memberships', async () => {
		await render(EventRoute as Component<{ params: { code: string } }>, {
			params: { code: 'E-SEED-0002' }
		});
		failRead();
		await new Promise((resolve) => setTimeout(resolve, 100));
		session.organizersFailed = false;
		session.organizers = [];
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	});
});

describe('the report page route on a failed memberships read', () => {
	beforeEach(() => {
		uploads.length = 0;
		start('manager@example.com', [membershipAs('match_manager')], {
			answer: eventListAnswers,
			cookies: 'csrftoken=made-up-token'
		});
	});

	it('does not run the load again', async () => {
		await render(ReportRoute as Component<{ params: { code: string } }>, {
			params: { code: 'F-MOCK-0001' }
		});
		failRead();
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(invalidateAll).not.toHaveBeenCalled();
	});
});

describe.each([
	['the upload page', EventRoute, 'E-SEED-0002'],
	['the report page', ReportRoute, 'F-MOCK-0001']
] as const)('%s mounted before the memberships are known', (_name, Page, code) => {
	beforeEach(() => {
		// Signed in again in place after the load: the memberships are not known yet.
		start('manager@example.com', null);
	});

	it('runs the load again when the memberships read then fails', async () => {
		expect(session.organizers).toBeNull();
		await render(Page as Component<{ params: { code: string } }>, { params: { code } });
		session.organizers = [];
		session.organizersFailed = true;
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	});
});

describe.each([
	['the Event page', EventRoute, 'E-SEED-0002'],
	['the report page', ReportRoute, 'F-MOCK-0001']
] as const)('%s', (_name, Page, code) => {
	beforeEach(() => {
		start('organizer@example.com', [membershipAs('admin')]);
	});

	it('runs the load again once when the memberships come back empty', async () => {
		await render(Page as Component<{ params: { code: string } }>, { params: { code } });
		expect(invalidateAll).not.toHaveBeenCalled();
		session.organizers = [];
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
		session.organizers = [];
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(invalidateAll).toHaveBeenCalledOnce();
		session.organizers = [membershipAs('admin')];
		await new Promise((resolve) => setTimeout(resolve, 50));
		session.organizers = [];
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledTimes(2));
	});
});

describe.each([
	['the upload page', EventRoute, 'E-SEED-0002'],
	['the report page', ReportRoute, 'F-MOCK-0001']
] as const)('%s when the account comes back in place', (_name, Page, code) => {
	beforeEach(() => {
		start('manager@example.com', [membershipAs('match_manager')]);
	});

	it('runs the load again after another account and back, when the read fails', async () => {
		await render(Page as Component<{ params: { code: string } }>, { params: { code } });
		session.apply({ status: 'signed_in', email: 'other-manager@example.com' });
		session.apply({ status: 'signed_in', email: 'manager@example.com' });
		failRead();
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	});

	it('runs the load again after a sign-out and back, when the read fails', async () => {
		await render(Page as Component<{ params: { code: string } }>, { params: { code } });
		session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email: 'manager@example.com' });
		failRead();
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	});
});

describe.each([
	['the upload page', EventRoute, 'E-SEED-0002'],
	['the report page', ReportRoute, 'F-MOCK-0001']
] as const)('%s after an in-place account switch', (_name, Page, code) => {
	beforeEach(() => {
		start('manager@example.com', [membershipAs('match_manager')]);
	});

	it("runs the load again when the new account's memberships read fails", async () => {
		await render(Page as Component<{ params: { code: string } }>, { params: { code } });
		session.apply({ status: 'signed_in', email: 'other-manager@example.com' });
		session.organizers = [];
		session.organizersFailed = true;
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	});
});
