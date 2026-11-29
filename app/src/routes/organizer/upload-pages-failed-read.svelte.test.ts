/**
 * A failed read of the memberships (empty, and marked to be read again) is not the member
 * leaving. The upload page's route must not run its load again for it: a second failure would
 * answer not found and unmount the form while an upload is on its way. Only a read that
 * succeeds and finds no memberships takes the page away. The same holds for the report page.
 */
import type { Component } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page } from 'vitest/browser';
import { invalidateAll } from '$app/navigation';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import EventRoute from './events/[code]/+page.svelte';
import ReportRoute from './results-files/[code]/+page.svelte';

const uploads: string[] = [];

/** The Event list answers; an upload and a report read never do. */
const fakeFetch: typeof fetch = async (input, init) => {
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
	return new Promise<Response>(() => undefined);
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
vi.mock('$app/navigation', () => ({ invalidateAll: vi.fn(async () => {}), goto: vi.fn() }));

const MEMBER: OrganizerMembership = {
	organizer: 'G-K7MQ-2RD4',
	name: 'Larkspur Paddle League',
	role: 'match_manager',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};

/** What a failed read leaves, as `readAccountState` writes it. */
function failRead() {
	session.organizers = [];
	session.organizersFailed = true;
}

beforeEach(() => {
	uploads.length = 0;
	vi.mocked(invalidateAll).mockClear();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [MEMBER];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe('the upload page route on a failed memberships read', () => {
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
		const box = page.getByRole('checkbox', { name: 'Every player in this file is 13 or older.' });
		await box.click();
		await page.getByRole('button', { name: 'Upload results' }).click();
		await vi.waitFor(() => expect(uploads).toHaveLength(1));

		failRead();
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(invalidateAll).not.toHaveBeenCalled();
		await expect.element(box).toBeChecked();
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
	it('does not run the load again', async () => {
		await render(ReportRoute as Component<{ params: { code: string } }>, {
			params: { code: 'F-MOCK-0001' }
		});
		failRead();
		await new Promise((resolve) => setTimeout(resolve, 200));
		expect(invalidateAll).not.toHaveBeenCalled();
	});
});
