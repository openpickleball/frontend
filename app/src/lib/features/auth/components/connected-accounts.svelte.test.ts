/** "Sign-in accounts" on Password and security (frontend#765, criteria 7 and 9). Made-up data only. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError, noWayToConfirm, type AppErrorKind } from '#lib/api/index.js';
import {
	disconnectAccount,
	listConnectedAccounts,
	offeredProviders,
	startRoundTrip,
	type ConnectedAccount
} from '../provider-sign-in.js';
import { reauthPrompt } from '../reauth.svelte.js';
import { refreshSession } from '../services.js';
import { session } from '../session.svelte.js';
import ConnectedAccounts from './connected-accounts.svelte';

vi.mock('../provider-sign-in.js', () => ({
	offeredProviders: vi.fn(),
	listConnectedAccounts: vi.fn(),
	disconnectAccount: vi.fn(),
	startRoundTrip: vi.fn()
}));
vi.mock('../services.js', () => ({ refreshSession: vi.fn() }));
vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

const ONE = { id: 'one', name: 'Made Up One' };
const TWO = { id: 'two', name: 'Made Up Two' };
const EMAIL = 'tamsin.vale@example.com';
const connected = (provider: typeof ONE, uid = 'secret-uid'): ConnectedAccount => ({
	uid,
	provider
});
const problem = (code: string, kind: AppErrorKind = 'validation', message = 'No.') =>
	new AppError({ kind, status: kind === 'network' ? null : 400, code, message, fields: {} });

beforeEach(() => {
	session.apply({ status: 'signed_in', email: EMAIL });
	vi.mocked(offeredProviders).mockReset().mockResolvedValue([ONE, TWO]);
	vi.mocked(listConnectedAccounts)
		.mockReset()
		.mockResolvedValue([connected(ONE)]);
	vi.mocked(disconnectAccount).mockReset().mockResolvedValue([]);
	vi.mocked(startRoundTrip).mockReset().mockResolvedValue(undefined);
	vi.mocked(refreshSession).mockReset().mockResolvedValue({ status: 'signed_in', email: EMAIL });
});
afterEach(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
	session.reset();
});

type Screen = Awaited<ReturnType<typeof render>>;
const button = (screen: Screen, name: string) => screen.getByRole('button', { name, exact: true });
const asked = () => vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());

describe('the section', () => {
	it('is not there, and reads no accounts, with no provider to offer', async () => {
		vi.mocked(offeredProviders).mockResolvedValue([]);
		const screen = await render(ConnectedAccounts);
		await vi.waitFor(() => expect(offeredProviders).toHaveBeenCalledOnce());
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(screen.container.textContent?.trim()).toBe('');
		expect(listConnectedAccounts).not.toHaveBeenCalled();
	});

	it('names each provider, and never the account at it', async () => {
		const screen = await render(ConnectedAccounts);
		await expect
			.element(screen.getByRole('heading', { level: 2, name: 'Sign-in accounts' }))
			.toBeVisible();
		await expect.element(button(screen, 'Disconnect Made Up One')).toBeVisible();
		await expect.element(button(screen, 'Connect Made Up Two')).toBeVisible();
		expect(screen.container.innerHTML).not.toContain('secret-uid');
	});

	it('says when it can not be read, and tries again', async () => {
		vi.mocked(listConnectedAccounts).mockRejectedValueOnce(problem('server', 'server'));
		const screen = await render(ConnectedAccounts);
		await expect
			.element(
				screen.getByText(
					"We can't load your sign-in accounts right now. Something went wrong on our side. Wait a moment, then try again."
				)
			)
			.toBeVisible();
		await button(screen, 'Try again').click();
		await expect.element(button(screen, 'Disconnect Made Up One')).toBeVisible();
	});

	it('asks to check the connection only when there is none', async () => {
		vi.mocked(listConnectedAccounts).mockRejectedValueOnce(problem('network', 'network'));
		const screen = await render(ConnectedAccounts);
		await expect
			.element(
				screen.getByText(
					"We can't load your sign-in accounts right now. Check your connection and try again."
				)
			)
			.toBeVisible();
	});
});

describe('Connect', () => {
	it('asks first, checks the account, then leaves for the provider', async () => {
		const screen = await render(ConnectedAccounts);
		await button(screen, 'Connect Made Up Two').click();
		await asked();
		expect(refreshSession).not.toHaveBeenCalled();
		reauthPrompt.settle(true);
		await vi.waitFor(() =>
			expect(vi.mocked(startRoundTrip).mock.calls).toEqual([
				['two', expect.objectContaining({ process: 'connect', next: '/profile/security' })]
			])
		);
		expect(refreshSession).toHaveBeenCalledOnce();
	});

	it('sends nothing after Cancel, and works again', async () => {
		const screen = await render(ConnectedAccounts);
		await button(screen, 'Connect Made Up Two').click();
		await asked();
		reauthPrompt.settle(false);
		await expect
			.element(button(screen, 'Connect Made Up Two'))
			.toHaveAttribute('aria-disabled', 'false');
		expect(startRoundTrip).not.toHaveBeenCalled();
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
	});

	it('sends nothing for another account', async () => {
		vi.mocked(refreshSession).mockResolvedValue({
			status: 'signed_in',
			email: 'other@example.com'
		});
		const screen = await render(ConnectedAccounts);
		await button(screen, 'Connect Made Up Two').click();
		await asked();
		reauthPrompt.settle(true);
		await vi.waitFor(() => expect(refreshSession).toHaveBeenCalledOnce());
		await new Promise((resolve) => setTimeout(resolve, 0));
		expect(startRoundTrip).not.toHaveBeenCalled();
	});

	it('says why it could not start', async () => {
		vi.mocked(startRoundTrip).mockRejectedValue(problem('network', 'network', 'No connection.'));
		const screen = await render(ConnectedAccounts);
		await button(screen, 'Connect Made Up Two').click();
		await asked();
		reauthPrompt.settle(true);
		await expect.element(screen.getByText('No connection.')).toBeVisible();
	});
});

describe('Disconnect', () => {
	const press = async (screen: Screen) => {
		await button(screen, 'Disconnect Made Up One').click();
		await screen.getByRole('alertdialog').getByRole('button', { name: 'Disconnect' }).click();
	};

	it('asks in a dialog, then shows what is left', async () => {
		const screen = await render(ConnectedAccounts);
		await press(screen);
		await expect.element(screen.getByText('Made Up One is disconnected.')).toBeVisible();
		expect(vi.mocked(disconnectAccount).mock.calls).toEqual([[connected(ONE)]]);
		await expect.element(button(screen, 'Connect Made Up One')).toBeVisible();
	});

	it('sends nothing for another account', async () => {
		vi.mocked(refreshSession).mockResolvedValue({
			status: 'signed_in',
			email: 'other@example.com'
		});
		const screen = await render(ConnectedAccounts);
		await press(screen);
		await vi.waitFor(() => expect(refreshSession).toHaveBeenCalledOnce());
		expect(disconnectAccount).not.toHaveBeenCalled();
	});

	it('reads the list again for one that is not there', async () => {
		vi.mocked(disconnectAccount).mockRejectedValue(problem('account_not_found'));
		const screen = await render(ConnectedAccounts);
		await expect.element(button(screen, 'Disconnect Made Up One')).toBeVisible();
		vi.mocked(listConnectedAccounts).mockResolvedValue([]);
		await press(screen);
		await expect.element(screen.getByText('Made Up One is disconnected.')).toBeVisible();
		expect(listConnectedAccounts).toHaveBeenCalledTimes(2);
	});

	it.each([
		[problem('no_password'), /Your account has no password/],
		[noWayToConfirm(401), /Set a password in Password and security/],
		[problem('server', 'server', 'Our side.'), /Our side\./]
	])('keeps the dialog open and says why (%s)', async (cause, words) => {
		vi.mocked(disconnectAccount).mockRejectedValue(cause);
		const screen = await render(ConnectedAccounts);
		await press(screen);
		await expect.element(screen.getByRole('alertdialog').getByText(words)).toBeVisible();
		expect(session.isSignedIn).toBe(true);
	});

	it('marks this device signed out when the session has ended', async () => {
		vi.mocked(disconnectAccount).mockRejectedValue(
			new AppError({
				kind: 'unauthenticated',
				status: 401,
				code: 'unauthenticated',
				message: 'Signed out.',
				fields: {}
			})
		);
		const screen = await render(ConnectedAccounts);
		await press(screen);
		await vi.waitFor(() => expect(session.expired).toBe(true));
	});
});

describe('an account with no password', () => {
	beforeEach(() => {
		session.apply({ status: 'signed_in', email: EMAIL, passwordless: true });
	});

	it('can not disconnect its last one, and says why', async () => {
		session.mfaEnrolled = true;
		const screen = await render(ConnectedAccounts);
		await expect.element(button(screen, 'Connect Made Up Two')).toBeVisible();
		await expect.element(screen.getByText(/You can't disconnect it/)).toBeVisible();
		expect(button(screen, 'Disconnect Made Up One').elements()).toHaveLength(0);
	});

	it('can disconnect one of two', async () => {
		session.mfaEnrolled = true;
		vi.mocked(listConnectedAccounts).mockResolvedValue([connected(ONE), connected(TWO)]);
		const screen = await render(ConnectedAccounts);
		await expect.element(button(screen, 'Disconnect Made Up One')).toBeVisible();
	});

	it('has no button at all with no way to confirm, and is told to set a password', async () => {
		session.mfaEnrolled = false;
		vi.mocked(listConnectedAccounts).mockResolvedValue([connected(ONE)]);
		const screen = await render(ConnectedAccounts);
		await expect.element(screen.getByText(/Set a password first/)).toBeVisible();
		expect(screen.getByRole('button').elements()).toHaveLength(0);
	});
});
