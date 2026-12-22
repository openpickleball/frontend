/**
 * "Use another way to sign in" while another tab signed in: the page goes on as that account
 * (review finding 2, frontend#765). Made-up data only.
 */
import { afterEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { endProviderSignup } from '../provider-sign-in.js';
import { session } from '../session.svelte.js';
import ProviderCallback from './provider-callback.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}), invalidateAll: vi.fn() }));
vi.mock('../provider-sign-in.js', () => ({
	SIGNUP_GONE: 'signup_gone',
	pendingProviderEmail: vi.fn(async () => ({ email: '', verified: false })),
	finishProviderSignup: vi.fn(),
	endProviderSignup: vi.fn()
}));

afterEach(() => session.reset());

it('goes on to next as the account that signed in, never to Sign in', async () => {
	session.apply({ status: 'signed_out', providerSignup: { id: 'made-up', name: 'Made Up' } });
	vi.mocked(endProviderSignup).mockImplementation(async () => {
		session.apply({ status: 'signed_in', email: 'tamsin.vale@example.com' });
	});
	const screen = await render(ProviderCallback, {
		search: new URLSearchParams({ next: '/matches' })
	});
	await screen.getByRole('button', { name: 'Use another way to sign in' }).click();
	await vi.waitFor(() => expect(goto).toHaveBeenCalled());
	await new Promise((resolve) => setTimeout(resolve, 0));
	expect(vi.mocked(goto).mock.calls).toEqual([['/matches', { replaceState: true }]]);
});
