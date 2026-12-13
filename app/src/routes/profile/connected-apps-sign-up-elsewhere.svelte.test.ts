/**
 * Connected apps when another tab signed out and signed up as someone else (frontend#277). The
 * removal finds a pending verification and Sign in opens, which must not say that the link went to
 * the account that was signed in here. Made-up players and apps only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '#lib/features/auth/index.js';
import LoginPage from '../account/login/+page.svelte';
import Page from './connected-apps/+page.svelte';

const { list, remove, invalidateAll } = vi.hoisted(() => ({
	list: vi.fn<() => Promise<unknown[]>>(),
	remove: vi.fn<(application: string) => Promise<void>>(),
	invalidateAll: vi.fn<() => Promise<void>>()
}));
vi.mock('$app/state', () => ({
	page: { url: new URL('http://localhost/account/login?next=%2Fprofile%2Fconnected-apps') }
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll }));
vi.mock('#lib/features/auth/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	// As the real one: the answer goes into the session store, with no typed address.
	refreshSession: async () => {
		session.apply({ status: 'pending_verification' });
		return { status: 'pending_verification' };
	}
}));
vi.mock('#lib/features/linking/services.js', async (importOriginal) => ({
	...(await importOriginal<Record<string, unknown>>()),
	listLinkedApps: list,
	removeLinkedApp: remove
}));

const OLD = 'player@example.com';

beforeEach(() => {
	vi.resetAllMocks();
	list.mockResolvedValue([
		{
			application: 'planner-id',
			name: 'Paddle Planner',
			owner: { kind: 'platform', organizer: null, name: null },
			scopes: [],
			linked_at: '2026-03-14T18:00:00Z',
			last_used_at: null
		}
	]);
	invalidateAll.mockResolvedValue();
	session.apply({ status: 'signed_in', email: OLD });
});
afterEach(() => session.reset());

it('a sign-up in another tab: Sign in does not say the link went to the old account', async () => {
	const screen = await render(Page);
	await screen.getByRole('button', { name: 'Remove access for Paddle Planner' }).click();
	await screen
		.getByRole('alertdialog')
		.getByRole('button', { name: 'Remove access', exact: true })
		.click();
	await vi.waitFor(() => expect(invalidateAll).toHaveBeenCalledOnce());
	expect(remove).not.toHaveBeenCalled();
	await screen.unmount();

	// Where the guard sends a player who isn't signed in.
	const login = await render(LoginPage);
	await expect.element(login.getByText('Check your email')).toBeVisible();
	expect(document.body.textContent).toContain('We sent a link to');
	expect(document.body.textContent).not.toContain(OLD);
});
