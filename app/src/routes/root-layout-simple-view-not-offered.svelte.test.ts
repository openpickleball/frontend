/** Where Simple view is not offered, a stored choice changes nothing (frontend#758). */
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page } from '$app/state';
import { session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';

vi.hoisted(() => localStorage.setItem('simple-view', 'on'));

// Not offered: the flag module is mocked off, as builds were before frontend#764 released it.
vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: false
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

afterAll(() => localStorage.removeItem('simple-view'));

afterEach(() => {
	(page.url as URL).pathname = '/';
	vi.restoreAllMocks();
	session.reset();
});

describe('root layout where Simple view is not offered', () => {
	it('keeps the standard layout with simple-view = on stored', async () => {
		vi.spyOn(myCode, 'peek').mockResolvedValue();
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		(page.url as URL).pathname = '/settings';
		const screen = await render(RootLayout, { children, params: {}, data: {} });
		await expect.element(screen.getByText('page', { exact: true })).toBeVisible();
		expect(screen.getByRole('navigation').elements().length).toBeGreaterThan(0);
		expect(screen.getByRole('link', { name: 'Back to Home' }).elements()).toHaveLength(0);
	});
});
