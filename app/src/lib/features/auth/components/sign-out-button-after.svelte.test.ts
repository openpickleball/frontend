import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { goto } from '$app/navigation';
import { logout, signOutWarning } from '../services.js';
import SignOutButton from './sign-out-button.svelte';

vi.mock('../services.js', () => ({ logout: vi.fn(), signOutWarning: vi.fn(() => null) }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(async () => {}) }));

beforeEach(() => {
	vi.mocked(goto).mockClear();
	vi.mocked(logout).mockReset();
	vi.mocked(logout).mockResolvedValue();
	vi.mocked(signOutWarning).mockReturnValue(null);
});

describe('SignOutButton with its own way out', () => {
	it.each([
		['works', () => Promise.resolve()],
		['fails', () => Promise.reject(new Error('no answer'))]
	])('asks the page where to go when the sign out %s, not Sign in', async (_, answer) => {
		vi.mocked(logout).mockImplementation(answer);
		const onsignedout = vi.fn();
		const screen = await render(SignOutButton, { onsignedout });
		await screen.getByRole('button', { name: 'Sign out' }).click();
		await vi.waitFor(() => expect(onsignedout).toHaveBeenCalledOnce());
		expect(goto).not.toHaveBeenCalled();
	});

	it('goes to Sign in without one, as before', async () => {
		const screen = await render(SignOutButton);
		await screen.getByRole('button', { name: 'Sign out' }).click();
		await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
		expect(vi.mocked(goto).mock.calls[0]).toEqual(['/account/login']);
	});
});
