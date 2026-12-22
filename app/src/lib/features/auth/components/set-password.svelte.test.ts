/** A first password for an account that has none (frontend#765, criterion 8). Made-up data only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { refreshSession, requestPasswordReset } from '../services.js';
import { session } from '../session.svelte.js';
import ChangePasswordForm from './change-password-form.svelte';
import SetPassword from './set-password.svelte';

vi.mock('../services.js', () => ({
	refreshSession: vi.fn(),
	requestPasswordReset: vi.fn(),
	changePassword: vi.fn()
}));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

const EMAIL = 'tamsin.vale@example.com';

beforeEach(() => {
	session.apply({ status: 'signed_in', email: EMAIL, passwordless: true });
	vi.mocked(refreshSession).mockReset().mockResolvedValue({ status: 'signed_in', email: EMAIL });
	vi.mocked(requestPasswordReset).mockReset().mockResolvedValue(undefined);
});
afterEach(() => session.reset());

describe('SetPassword, by email', () => {
	it('says what the link does before the press, then sends it to the account', async () => {
		const screen = await render(SetPassword);
		await expect
			.element(screen.getByRole('heading', { level: 2, name: 'Set a password' }))
			.toBeVisible();
		await expect
			.element(
				screen.getByText(
					'Using the link signs you out on every device, this one too, and may disconnect your sign-in accounts. After that, sign in with your new password. If a sign-in account is no longer connected, you can connect it again here.',
					{ exact: true }
				)
			)
			.toBeVisible();
		expect(requestPasswordReset).not.toHaveBeenCalled();
		await screen.getByRole('button', { name: 'Email me a link' }).click();
		await expect.element(screen.getByText(`We sent a link to ${EMAIL}.`)).toBeVisible();
		expect(vi.mocked(requestPasswordReset).mock.calls).toEqual([[EMAIL]]);
	});

	it('sends nothing for another account', async () => {
		vi.mocked(refreshSession).mockResolvedValue({
			status: 'signed_in',
			email: 'other@example.com'
		});
		const screen = await render(SetPassword);
		await screen.getByRole('button', { name: 'Email me a link' }).click();
		await expect
			.element(screen.getByRole('button', { name: 'Email me a link' }))
			.toHaveAttribute('aria-disabled', 'false');
		expect(requestPasswordReset).not.toHaveBeenCalled();
	});

	it('says why when it was not sent', async () => {
		vi.mocked(requestPasswordReset).mockRejectedValue(
			new AppError({
				kind: 'throttled',
				status: 429,
				code: 'throttled',
				message: 'Too many tries.',
				fields: {}
			})
		);
		const screen = await render(SetPassword);
		await screen.getByRole('button', { name: 'Email me a link' }).click();
		await expect.element(screen.getByText('Too many tries.')).toBeVisible();
	});
});

describe('ChangePasswordForm for a first password', () => {
	it('asks for the new password twice, and never for a current one', async () => {
		const changePassword = vi.fn(async () => {
			session.passwordless = false;
		});
		const screen = await render(ChangePasswordForm, { deps: { changePassword } });
		await expect.element(screen.getByRole('group', { name: 'Set a password' })).toBeVisible();
		expect(screen.getByLabelText('Current password').elements()).toHaveLength(0);
		await screen.getByLabelText('New password', { exact: true }).fill('a-fresh-mock-pass-42');
		await screen.getByRole('button', { name: 'Set password' }).click();
		await expect.element(screen.getByText("The new passwords don't match.")).toBeVisible();
		await screen
			.getByLabelText('Confirm new password', { exact: true })
			.fill('a-fresh-mock-pass-42');
		await screen.getByRole('button', { name: 'Set password' }).click();
		await expect
			.element(screen.getByText('Password set. Your other signed-in devices were signed out.'))
			.toBeVisible();
		expect(changePassword.mock.calls).toEqual([[null, 'a-fresh-mock-pass-42']]);
		// Now it has one, so the next change asks for it.
		await expect.element(screen.getByLabelText('Current password')).toBeVisible();
	});
});
