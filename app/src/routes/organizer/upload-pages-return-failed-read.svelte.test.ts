/**
 * Once the account leaves, an upload page no longer holds content for it, even when the same
 * account comes back in place. A failed memberships read on its return must run the load again,
 * never leave the page loading.
 */
import type { Component } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import EventRoute from './events/[code]/+page.svelte';
import ReportRoute from './results-files/[code]/+page.svelte';

// The organizer reads never answer: this test is about the memberships only.
vi.mock('#lib/api/index.js', async (importOriginal) => {
	const actual = await importOriginal<Record<string, unknown>>();
	const createApi = actual.createApi as (options: {
		fetch: typeof fetch;
		getCookies: () => string;
	}) => unknown;
	return {
		...actual,
		api: createApi({ fetch: () => new Promise<Response>(() => undefined), getCookies: () => '' })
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

beforeEach(() => {
	vi.mocked(invalidateAll).mockClear();
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.organizers = [MEMBER];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe.each([
	['the upload page', EventRoute, 'E-SEED-0002'],
	['the report page', ReportRoute, 'F-MOCK-0001']
] as const)('%s when the account comes back in place', (_name, Page, code) => {
	function failRead() {
		session.organizers = [];
		session.organizersFailed = true;
	}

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
