/**
 * What the root layout does about signing out (frontend#652): it lets a sign out wait for its
 * clean-up, and keeps the terms notice off the sign-out page. Made-up addresses only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page } from '$app/state';
import { agreements, session } from '#lib/features/auth/index.js';
import { devicePush } from '#lib/features/notifications/index.js';
import { offlineQueue } from '#lib/features/offline/index.js';
import { myCode } from '#lib/features/players/index.js';
// eslint-disable-next-line boundaries/dependencies -- the test looks inside the store the layout clears
import {
	keepList as keepRanking,
	recallList as recallRanking
} from '#lib/features/players/index.js';
import RootLayout from './+layout.svelte';

vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	invalidateAll: vi.fn(),
	goto: vi.fn()
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/') } }));
// Keep the real store, and catch what the layout runs on a sign out.
let cleanUp: (email: string | null) => unknown = () => {
	throw new Error('the layout listens to no sign out');
};
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	onSignOut: vi.fn((listener: typeof cleanUp) => {
		cleanUp = listener;
		return () => {};
	})
}));
vi.mock('#lib/features/notifications/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listNotifications: vi.fn(async () => ({ items: [], count: 0, unreadCount: 0 }))
}));

const children = createRawSnippet(() => ({ render: () => '<p>page</p>' }));
const props = { children, params: {}, data: {} };
const EMAIL = 'quill@example.com';
const DRAFT = 'open:v1:record-draft:P-AAAA-BBBB';

beforeEach(() => {
	vi.spyOn(myCode, 'peek').mockResolvedValue();
	vi.spyOn(devicePush, 'check').mockResolvedValue();
	session.apply({ status: 'signed_in', email: EMAIL });
});
afterEach(() => {
	vi.restoreAllMocks();
	(page.url as URL).pathname = '/';
	sessionStorage.removeItem(DRAFT);
	agreements.reset();
	session.reset();
});

describe('root layout sign-out clean-up', () => {
	it.each([
		['the unsent matches', 'matches'],
		['the push subscription', 'push']
	] as const)('waits for %s, and drops the kept record form at once', async (_, last) => {
		let removed = () => {};
		let dropped = () => {};
		const forgetEmail = vi
			.spyOn(offlineQueue, 'forgetEmail')
			.mockReturnValue(new Promise((resolve) => (removed = resolve)));
		vi.spyOn(devicePush, 'forget').mockReturnValue(new Promise((resolve) => (dropped = resolve)));
		await render(RootLayout, props);
		sessionStorage.setItem(DRAFT, '{}');
		const over = vi.fn();
		const ended = Promise.resolve(cleanUp(EMAIL)).then(over);
		expect(forgetEmail).toHaveBeenCalledWith(EMAIL);
		expect(sessionStorage.getItem(DRAFT)).toBeNull();
		(last === 'matches' ? dropped : removed)();
		await new Promise((resolve) => setTimeout(resolve, 50));
		expect(over).not.toHaveBeenCalled();
		(last === 'matches' ? removed : dropped)();
		await ended;
		expect(over).toHaveBeenCalled();
	});
});

describe('root layout and the kept rankings', () => {
	const ranking = { format: 'doubles' as const, area: { region: '', city: '' }, entries: [] };
	const keep = () =>
		keepRanking('1', '0 quill', {
			...ranking,
			areaTooSmall: false,
			demonstration: true,
			hasMore: false
		});

	it('drops them on a sign out', async () => {
		vi.spyOn(offlineQueue, 'forgetEmail').mockResolvedValue();
		vi.spyOn(devicePush, 'forget').mockResolvedValue();
		await render(RootLayout, props);
		keep();
		await cleanUp(EMAIL);
		expect(recallRanking('1', '0 quill')).toBeNull();
	});

	it('drops them when another account signs in', async () => {
		vi.spyOn(devicePush, 'forget').mockResolvedValue();
		await render(RootLayout, props);
		keep();
		session.apply({ status: 'signed_in', email: 'wren@example.com' });
		await vi.waitFor(() => expect(recallRanking('1', '0 quill')).toBeNull());
	});
});

describe('root layout on the sign-out page', () => {
	it('shows no terms notice and no nav: the page has one job', async () => {
		(page.url as URL).pathname = '/account/sign-out';
		const screen = await render(RootLayout, props);
		agreements.status = 'held';
		agreements.pending = ['terms_of_service'];
		await expect.element(screen.getByText('page', { exact: true })).toBeVisible();
		expect(screen.getByTestId('agreements-notice').elements()).toHaveLength(0);
		expect(screen.getByRole('navigation').elements()).toHaveLength(0);
	});
});
