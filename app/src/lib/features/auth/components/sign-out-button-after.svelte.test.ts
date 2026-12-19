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

describe('SignOutButton after a sign out', () => {
	it('goes to Sign in, with a new history entry', async () => {
		const screen = await render(SignOutButton);
		await screen.getByRole('button', { name: 'Sign out' }).click();
		await vi.waitFor(() => expect(goto).toHaveBeenCalledOnce());
		expect(vi.mocked(goto).mock.calls[0]).toEqual([
			'/account/login',
			expect.objectContaining({ replaceState: false })
		]);
	});
});
