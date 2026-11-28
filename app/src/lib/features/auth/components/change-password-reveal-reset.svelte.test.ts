/**
 * Review finding (plan `change-password`, fix 1): a field the player switched to Show stayed
 * `type="text"` after a good change, so the next password typed in it was visible.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { session } from '../session.svelte.js';
import ChangePasswordForm from './change-password-form.svelte';

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	session.reset();
});

it('hides every password field again after a good change', async () => {
	const screen = await render(ChangePasswordForm, {
		deps: { changePassword: vi.fn(async () => {}), invalidateAll: vi.fn(async () => {}) }
	});
	const current = screen.getByLabelText('Current password', { exact: true });
	const next = screen.getByLabelText('New password', { exact: true });
	const confirm = screen.getByLabelText('Confirm new password', { exact: true });
	await current.fill('the-old-mock-pass');
	await next.fill('a-new-mock-pass-9');
	await confirm.fill('a-new-mock-pass-9');
	await screen.getByRole('button', { name: 'Show current password', exact: true }).click();
	await screen.getByRole('button', { name: 'Show new password', exact: true }).click();
	await screen.getByRole('button', { name: 'Show confirm new password', exact: true }).click();
	await expect.element(next).toHaveAttribute('type', 'text');

	await screen.getByRole('button', { name: 'Change password' }).click();
	await expect.poll(() => screen.getByRole('status').elements().length).toBe(1);

	for (const field of [current, next, confirm]) {
		await expect.element(field).toHaveValue('');
		await expect.element(field).toHaveAttribute('type', 'password');
	}
	expect(screen.getByRole('button', { name: /^Hide / }).elements()).toHaveLength(0);
	expect(screen.getByRole('button', { name: /^Show / }).elements()).toHaveLength(3);
});
