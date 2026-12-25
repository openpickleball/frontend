/** The root layout draws the Simple layout when Simple view is on (frontend#758). */
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page } from '$app/state';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';

// The choice is read when its module loads, so the device holds it before anything imports it.
vi.hoisted(() => localStorage.setItem('simple-view', 'on'));

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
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

const { default: RootLayout } = await import('./+layout.svelte');

const children = createRawSnippet(() => ({ render: () => '<p>page</p>' }));
const props = { children, params: {}, data: {} };

afterAll(() => localStorage.removeItem('simple-view'));

afterEach(() => {
	(page.url as URL).pathname = '/';
	vi.restoreAllMocks();
	session.reset();
});

function signIn() {
	vi.spyOn(myCode, 'peek').mockResolvedValue();
	session.apply({ status: 'signed_in', email: 'a@example.com' });
}

describe('root layout with Simple view on', () => {
	it('draws the Simple layout first, never the tab bar or side nav', async () => {
		signIn();
		(page.url as URL).pathname = '/settings';
		const screen = await render(RootLayout, props);
		// The first render: no standard nav, not even for a moment.
		expect(screen.getByRole('navigation').elements()).toHaveLength(0);
		await expect.element(screen.getByText('page', { exact: true })).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Back to Home', exact: true }))
			.toBeVisible();
		expect(screen.getByRole('navigation').elements()).toHaveLength(0);
		expect(document.querySelectorAll('[data-account-trigger]')).toHaveLength(0);
	});

	it('keeps the bare standard layout on an account page', async () => {
		(page.url as URL).pathname = '/account/login';
		const screen = await render(RootLayout, props);
		await expect.element(screen.getByText('page', { exact: true })).toBeVisible();
		await expect.element(screen.getByRole('button', { name: /theme/ })).toBeVisible();
		expect(screen.getByRole('link', { name: 'Back to Home' }).elements()).toHaveLength(0);
	});
});
