/**
 * The route may finish its load for a member and the account change in place before the page
 * mounts. The page then mounts holding nothing (the memberships are not known yet), so a failed
 * memberships read must run the load again, never leave the page loading.
 */
import type { Component } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { session } from '#lib/features/auth/index.js';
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

beforeEach(() => {
	vi.mocked(invalidateAll).mockClear();
	// Signed in again in place after the load: the memberships are not known yet.
	session.apply({ status: 'signed_in', email: 'manager@example.com' });
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe.each([
	['the upload page', EventRoute, 'E-SEED-0002'],
	['the report page', ReportRoute, 'F-MOCK-0001']
] as const)('%s mounted before the memberships are known', (_name, Page, code) => {
	it('runs the load again when the memberships read then fails', async () => {
		expect(session.organizers).toBeNull();
		await render(Page as Component<{ params: { code: string } }>, { params: { code } });
		session.organizers = [];
		session.organizersFailed = true;
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	});
});
