/**
 * Review finding (plan `change-password`, fix 4): the Change password FieldSet carried both the
 * section line and `max-w-md`, so its line was 28rem wide while every other section line runs
 * the full column. The line stays full width, and only the fields are limited to `max-w-md`.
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

it('keeps the section line full width and limits only the fields', async () => {
	const screen = await render(ChangePasswordForm, {
		deps: { changePassword: vi.fn(async () => {}), invalidateAll: vi.fn(async () => {}) }
	});
	const group = screen.getByRole('group', { name: 'Change password' });
	await expect.element(group).toBeVisible();
	const fieldset = group.element() as HTMLElement;
	expect(fieldset.classList).not.toContain('max-w-md');
	for (const label of ['Current password', 'New password', 'Confirm new password']) {
		const input = screen.getByLabelText(label, { exact: true }).element();
		const limit = input.closest('.max-w-md');
		expect(limit, label).not.toBeNull();
		expect(fieldset.contains(limit), label).toBe(true);
	}
});
