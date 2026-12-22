/**
 * A first password asks for no current one, so it must not reach an account that another tab signed
 * in to (review finding 1, frontend#765). Made-up data only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { reauthPrompt } from '../reauth.svelte.js';
import { refreshSession } from '../services.js';
import { session } from '../session.svelte.js';
import { allauthReauth } from '../testing/reauth.js';
import ChangePasswordForm from './change-password-form.svelte';

vi.mock('../services.js', () => ({ refreshSession: vi.fn(), changePassword: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

const EMAIL = 'tamsin.vale@example.com';
const PASSWORD = 'a-fresh-mock-pass-42';
const mine = { status: 'signed_in', email: EMAIL, passwordless: true } as const;
const other = { ...mine, email: 'other@example.com' };

const change = vi.fn<(current: string | null, next: string) => Promise<void>>();

beforeEach(() => {
	session.apply(mine);
	session.mfaEnrolled = true;
	change.mockReset().mockResolvedValue(undefined);
	vi.mocked(refreshSession).mockReset().mockResolvedValue(mine);
});
afterEach(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
	session.reset();
});

async function submit() {
	const screen = await render(ChangePasswordForm, { deps: { changePassword: change } });
	await screen.getByLabelText('New password', { exact: true }).fill(PASSWORD);
	await screen.getByLabelText('Confirm new password', { exact: true }).fill(PASSWORD);
	await screen.getByRole('button', { name: 'Set password' }).click();
	return screen;
}
const idle = (screen: Awaited<ReturnType<typeof submit>>) =>
	expect
		.element(screen.getByRole('button', { name: 'Set password' }))
		.toHaveAttribute('aria-disabled', 'false');

it('sends nothing for an account that another tab signed in to', async () => {
	vi.mocked(refreshSession).mockResolvedValue(other);
	const screen = await submit();
	await vi.waitFor(() => expect(refreshSession).toHaveBeenCalled());
	await idle(screen);
	expect(change).not.toHaveBeenCalled();
});

it('asks again after the prompt, which can stay open for long', async () => {
	change.mockRejectedValue(allauthReauth(['mfa_reauthenticate']));
	const screen = await submit();
	await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
	vi.mocked(refreshSession).mockResolvedValue(other);
	reauthPrompt.settle(true);
	await idle(screen);
	expect(change).toHaveBeenCalledOnce();
});

it('says why, and sends nothing, when the backend can not say who is signed in', async () => {
	vi.mocked(refreshSession).mockRejectedValue(
		new AppError({
			kind: 'network',
			status: null,
			code: 'network',
			message: 'No connection.',
			fields: {}
		})
	);
	const screen = await submit();
	await expect.element(screen.getByText('No connection.')).toBeVisible();
	expect(change).not.toHaveBeenCalled();
});
