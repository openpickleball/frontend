/**
 * Turning Simple view on or off swaps only the layout around the page (frontend#758). The page,
 * the agreements notice and the focus stay, so a hold that is already showing does not take focus
 * as if it were new.
 */
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { createRawSnippet, tick } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page } from '$app/state';
import { agreements, session } from '#lib/features/auth/index.js';
import { myCode } from '#lib/features/players/index.js';
import { simpleView } from '#lib/features/simple-view/index.js';

vi.mock('#lib/features/simple-view/flag.js', () => ({
	SIMPLE_VIEW_RELEASED: false,
	simpleViewOffered: true
}));
vi.mock('$app/navigation', () => ({
	afterNavigate: vi.fn(),
	invalidateAll: vi.fn(),
	goto: vi.fn()
}));
vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/settings') } }));
vi.mock('#lib/features/notifications/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listNotifications: vi.fn(async () => ({ items: [], count: 0, unreadCount: 0 }))
}));

const { default: RootLayout } = await import('./+layout.svelte');

const children = createRawSnippet(() => ({
	render: () => '<div><button type="button" id="probe">On the page</button></div>'
}));

afterAll(() => localStorage.removeItem('simple-view'));

afterEach(() => {
	(page.url as URL).pathname = '/settings';
	vi.restoreAllMocks();
	session.reset();
	agreements.reset();
	simpleView.chosen = false;
});

describe('root layout when Simple view turns off under an agreements hold', () => {
	it('keeps the page, the notice and the focus where they were', async () => {
		vi.spyOn(myCode, 'peek').mockResolvedValue();
		session.apply({ status: 'signed_in', email: 'a@example.com' });
		agreements.status = 'held';
		agreements.pending = ['terms_of_service', 'privacy_policy'];
		simpleView.chosen = true;
		const screen = await render(RootLayout, { children, params: {}, data: {} });
		await expect
			.element(screen.getByRole('link', { name: 'Back to Home', exact: true }))
			.toBeVisible();
		const notice = document.querySelector('[data-testid="agreements-notice"]');
		expect(notice).not.toBeNull();
		const probe = document.getElementById('probe') as HTMLButtonElement;
		// The player is using the page, so a hold that starts now would take focus.
		window.dispatchEvent(new KeyboardEvent('keydown'));
		probe.focus();

		simpleView.chosen = false;
		await tick();
		await expect.element(screen.getByRole('navigation').first()).toBeInTheDocument();

		expect(document.getElementById('probe')).toBe(probe);
		expect(document.querySelector('[data-testid="agreements-notice"]')).toBe(notice);
		expect(document.activeElement).toBe(probe);
	});
});
