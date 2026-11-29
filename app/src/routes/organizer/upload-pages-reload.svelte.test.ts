/**
 * The Event page and the report page, like `/organizer`, run their load again once when the
 * memberships come back empty (after a refusal, say), so a removed member gets not found. Once
 * per loss: another empty list does not run it again, and a membership coming back arms it.
 */
import type { Component } from 'svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { invalidateAll } from '$app/navigation';
import { session, type OrganizerMembership } from '#lib/features/auth/index.js';
import EventRoute from './events/[code]/+page.svelte';
import ReportRoute from './results-files/[code]/+page.svelte';

// The Event and report reads never answer: this test is about the memberships only.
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
	role: 'admin',
	verified: true,
	verification_requested: false,
	in_trial: false,
	trial: null
};

beforeEach(() => {
	vi.mocked(invalidateAll).mockClear();
	session.apply({ status: 'signed_in', email: 'organizer@example.com' });
	session.organizers = [MEMBER];
	session.mfaEnrolled = true;
});
afterEach(() => session.reset());

describe.each([
	['the Event page', EventRoute, 'E-SEED-0002'],
	['the report page', ReportRoute, 'F-MOCK-0001']
] as const)('%s', (_name, Page, code) => {
	it('runs the load again once when the memberships come back empty', async () => {
		await render(Page as Component<{ params: { code: string } }>, { params: { code } });
		expect(invalidateAll).not.toHaveBeenCalled();
		session.organizers = [];
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
		session.organizers = [];
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(invalidateAll).toHaveBeenCalledOnce();
		session.organizers = [MEMBER];
		await new Promise((resolve) => setTimeout(resolve, 50));
		session.organizers = [];
		await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledTimes(2));
	});
});
