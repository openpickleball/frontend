/** The link pages (frontend#520) have no nav, like the account pages. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page } from '$app/state';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import RootLayout from './+layout.svelte';

vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	invalidateAll: vi.fn(),
	goto: vi.fn()
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/') } }));
vi.mock('#lib/features/notifications/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listNotifications: vi.fn(async () => ({ items: [], count: 0, unreadCount: 0 }))
}));

const children = createRawSnippet(() => ({ render: () => '<p>page</p>' }));
const props = { children, params: {}, data: {} };

afterEach(() => {
	(page.url as URL).pathname = '/';
	vi.restoreAllMocks();
	session.reset();
});

describe('root layout on the link pages', () => {
	it.each([
		'/link/consent',
		'/link/continue',
		'/organizer/invites/made-up-key',
		'/clubs/invites/made-up-key'
	])('shows no nav on %s', async (pathname) => {
		vi.spyOn(myCode, 'peek').mockResolvedValue();
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		(page.url as URL).pathname = pathname;
		const screen = await render(RootLayout, props);
		await expect.element(screen.getByText('page', { exact: true })).toBeVisible();
		expect(screen.getByRole('navigation').elements()).toHaveLength(0);
		expect(document.querySelectorAll('[data-account-trigger]')).toHaveLength(0);
	});
});
