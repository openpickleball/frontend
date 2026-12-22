/**
 * "Sign-in accounts" while nobody knows whether a player with no password has two-factor (review
 * finding 3, frontend#765). Made-up data only.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { listConnectedAccounts, offeredProviders } from '../provider-sign-in.js';
import { session } from '../session.svelte.js';
import ConnectedAccounts from './connected-accounts.svelte';

vi.mock('../provider-sign-in.js', () => ({
	offeredProviders: vi.fn(),
	listConnectedAccounts: vi.fn(),
	disconnectAccount: vi.fn(),
	startRoundTrip: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

afterEach(() => session.reset());

it('lists them with no button, and does not say to set a password', async () => {
	const [one, two] = [
		{ id: 'one', name: 'Made Up One' },
		{ id: 'two', name: 'Made Up Two' }
	];
	vi.mocked(offeredProviders).mockResolvedValue([one, two, { id: 'three', name: 'Three' }]);
	vi.mocked(listConnectedAccounts).mockResolvedValue([
		{ uid: 'a', provider: one },
		{ uid: 'b', provider: two }
	]);
	session.apply({ status: 'signed_in', email: 'tamsin.vale@example.com', passwordless: true });
	const screen = await render(ConnectedAccounts);
	await expect.element(screen.getByText('Made Up Two', { exact: true })).toBeVisible();
	expect(screen.getByRole('button').elements()).toHaveLength(0);
	expect(screen.getByText(/Set a password first/).elements()).toHaveLength(0);
	session.mfaEnrolled = true;
	await expect.element(screen.getByRole('button', { name: 'Connect Three' })).toBeVisible();
});
