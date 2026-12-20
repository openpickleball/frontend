/**
 * The change password form (plan `change-password`, criteria 3 to 7): its fields, the checks
 * before sending, the busy state, and how each answer shows.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import type { Locator } from 'vitest/browser';
import { AppError, toAppError, type AppErrorFields } from '#lib/api/index.js';
import { BREACHED_PASSWORD_MESSAGE } from '../password-rules.js';
import { reauthPrompt } from '../reauth.svelte.js';
import { session } from '../session.svelte.js';
import ChangePasswordForm from './change-password-form.svelte';

type Change = (current: string, next: string) => Promise<void>;

/** Stands in for SvelteKit's `invalidateAll`, which re-runs the guard. */
const navigation = { invalidateAll: vi.fn(async () => {}) };

const CURRENT = 'the-old-mock-pass';
const NEXT = 'a-new-mock-pass-9';
const SUBMIT = { name: 'Change password' };
const DONE = 'Password changed. Your other signed-in devices were signed out.';

function appError(overrides: Partial<AppErrorFields>): AppError {
	return new AppError({
		kind: 'validation',
		status: 400,
		code: 'invalid',
		message: 'Please check the highlighted fields.',
		fields: {},
		...overrides
	});
}

const allauthError = (status: number, body: object) =>
	toAppError(body, new Response(null, { status }));

const reauthRequired = () =>
	allauthError(401, {
		status: 401,
		data: { flows: [{ id: 'reauthenticate' }] },
		meta: { is_authenticated: true }
	});

/** The text a locator's first element shows, spaces collapsed. Empty while it is not there. */
const textOf = (locator: Locator) =>
	(locator.elements()[0]?.textContent ?? '').replace(/\s+/g, ' ').trim();

/** Focus is on `element` or the box around it that takes focus, never left on the page body. */
const holdsFocus = (element: Element) => {
	const active = document.activeElement;
	return active !== null && active !== document.body && active.contains(element);
};

async function setup(changePassword: Change) {
	const screen = await render(ChangePasswordForm, {
		deps: { changePassword, invalidateAll: navigation.invalidateAll }
	});
	const current = screen.getByLabelText('Current password', { exact: true });
	const next = screen.getByLabelText('New password', { exact: true });
	const confirm = screen.getByLabelText('Confirm new password', { exact: true });
	const fill = async (a = CURRENT, b = NEXT, c = NEXT) => {
		await current.fill(a);
		await next.fill(b);
		await confirm.fill(c);
	};
	const submit = () => screen.getByRole('button', SUBMIT).click();
	return { screen, current, next, confirm, fill, submit };
}

beforeEach(() => {
	session.apply({ status: 'signed_in', email: 'player@example.com' });
});

afterEach(() => {
	navigation.invalidateAll.mockClear();
	reauthPrompt.settle(false);
	session.reset();
});

describe('ChangePasswordForm', () => {
	it('is a form section with three password fields, each with Show', async () => {
		const { screen, current, next, confirm } = await setup(vi.fn<Change>());
		await expect.element(screen.getByRole('group', { name: 'Change password' })).toBeVisible();
		await expect.element(current).toHaveAttribute('autocomplete', 'current-password');
		await expect.element(next).toHaveAttribute('autocomplete', 'new-password');
		await expect.element(confirm).toHaveAttribute('autocomplete', 'new-password');
		for (const field of [current, next, confirm]) {
			await expect.element(field).toHaveAttribute('type', 'password');
		}
		await expect
			.element(screen.getByText('At least 8 characters. Avoid one you use somewhere else.'))
			.toBeVisible();
		await screen.getByRole('button', { name: 'Show new password', exact: true }).click();
		await expect.element(next).toHaveAttribute('type', 'text');
		await expect.element(current).toHaveAttribute('type', 'password');
		expect(screen.getByRole('button', { name: /^Show / }).elements()).toHaveLength(2);
	});

	it('sends nothing when the new passwords do not match, and focuses the confirm field', async () => {
		const change = vi.fn<Change>();
		const { screen, confirm, fill, submit } = await setup(change);
		await fill(CURRENT, NEXT, 'something-else-1');
		await submit();
		await expect.element(screen.getByText("The new passwords don't match.")).toBeVisible();
		await expect.element(confirm).toHaveAttribute('aria-invalid', 'true');
		await expect.element(confirm).toHaveFocus();
		expect(change).not.toHaveBeenCalled();
	});

	it('checks every field at once and focuses the first bad one', async () => {
		const change = vi.fn<Change>();
		const { screen, current, submit } = await setup(change);
		await screen.getByLabelText('New password', { exact: true }).fill('short');
		await submit();
		await expect.element(screen.getByText('Enter your current password.')).toBeVisible();
		await expect.element(screen.getByText('Use at least 8 characters.')).toBeVisible();
		await expect.element(screen.getByText("The new passwords don't match.")).toBeVisible();
		await expect.element(current).toHaveFocus();
		expect(change).not.toHaveBeenCalled();
	});

	it('sends the current and new password, and nothing more while it runs', async () => {
		let finish: () => void = () => {};
		const change = vi.fn<Change>(() => new Promise<void>((resolve) => (finish = resolve)));
		const { screen, fill, submit } = await setup(change);
		await fill();
		await submit();
		expect(change).toHaveBeenCalledWith(CURRENT, NEXT);
		const button = screen.getByRole('button', { name: 'Saving…' });
		await expect.element(button).toHaveAttribute('aria-disabled', 'true');
		// aria-disabled keeps the button pressable, so press it as a player could.
		(button.element() as HTMLButtonElement).click();
		expect(change).toHaveBeenCalledTimes(1);
		finish();
		await expect
			.element(screen.getByRole('button', SUBMIT))
			.not.toHaveAttribute('aria-disabled', 'true');
	});

	it('clears the fields and says the other devices were signed out, with focus on it', async () => {
		const { screen, current, next, confirm, fill, submit } = await setup(
			vi.fn<Change>(async () => {})
		);
		await fill();
		await submit();
		const status = screen.getByRole('status');
		await expect.poll(() => textOf(status)).toContain(DONE);
		await expect.poll(() => holdsFocus(status.element())).toBe(true);
		await expect
			.element(status.getByRole('link', { name: 'Signed-in devices' }))
			.toHaveAttribute('href', '/account/sessions');
		for (const field of [current, next, confirm]) await expect.element(field).toHaveValue('');
		expect(session.isSignedIn).toBe(true);
		expect(navigation.invalidateAll).not.toHaveBeenCalled();
	});

	it('puts a wrong current password on the Current password field', async () => {
		const change = vi.fn<Change>(async () => {
			throw appError({ fields: { current_password: ['Please type your current password.'] } });
		});
		const { screen, current, fill, submit } = await setup(change);
		await fill();
		await submit();
		await expect.element(screen.getByText('Please type your current password.')).toBeVisible();
		await expect.element(current).toHaveAttribute('aria-invalid', 'true');
		await expect.element(current).toHaveFocus();
		// The field's own message is an alert too, so look for the form's notice.
		expect(screen.container.querySelector('[data-slot="alert"]')).toBeNull();
	});

	it('shows our own message for a breached new password', async () => {
		const change = vi.fn<Change>(async () => {
			throw appError({
				fields: { new_password: ['This password has appeared in a data breach.'] },
				fieldCodes: { new_password: ['password_breached'] }
			});
		});
		const { screen, next, fill, submit } = await setup(change);
		await fill();
		await submit();
		await expect.element(screen.getByText(BREACHED_PASSWORD_MESSAGE)).toBeVisible();
		await expect.element(next).toHaveAttribute('aria-invalid', 'true');
		await expect.element(next).toHaveFocus();
	});

	it('shows the backend message for another password rule', async () => {
		const change = vi.fn<Change>(async () => {
			throw appError({ fields: { new_password: ['This password is too common.'] } });
		});
		const { screen, fill, submit } = await setup(change);
		await fill();
		await submit();
		await expect.element(screen.getByText('This password is too common.')).toBeVisible();
	});

	it('shows the plain throttled message on a 429, not the sign-in pause', async () => {
		const change = vi.fn<Change>(async () => {
			throw allauthError(429, { status: 429 });
		});
		const { screen, fill, submit } = await setup(change);
		await fill();
		await submit();
		const alert = screen.getByRole('alert');
		await expect.poll(() => textOf(alert)).toBe('Too many attempts. Wait a moment and try again.');
		expect(textOf(alert)).not.toMatch(/Sign-in is paused/);
	});

	it('shows any other failure below the button and keeps what was typed', async () => {
		const change = vi.fn<Change>(async () => {
			throw appError({ kind: 'network', status: null, code: 'network', message: 'No connection.' });
		});
		const { screen, current, fill, submit } = await setup(change);
		await fill();
		await submit();
		await expect.element(screen.getByRole('alert')).toHaveTextContent('No connection.');
		await expect.element(current).toHaveValue(CURRENT);
	});

	it('sends the player to sign in when this session has ended', async () => {
		const change = vi.fn<Change>(async () => {
			throw allauthError(401, {
				status: 401,
				data: { flows: [{ id: 'login' }] },
				meta: { is_authenticated: false }
			});
		});
		const { screen, fill, submit } = await setup(change);
		await fill();
		await submit();
		await vi.waitFor(() => expect(session.status).toBe('signed_out'));
		expect(session.expired).toBe(true);
		expect(navigation.invalidateAll).toHaveBeenCalled();
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
	});

	it.each([
		['another account', 'next@example.com'],
		['the same player again', 'player@example.com']
	])('leaves %s signed in after a late 401 (frontend#609)', async (_, email) => {
		let answer = () => {};
		const change = vi.fn<Change>(
			() =>
				new Promise<void>((_resolve, reject) => {
					answer = () =>
						reject(
							allauthError(401, {
								status: 401,
								data: { flows: [{ id: 'login' }] },
								meta: { is_authenticated: false }
							})
						);
				})
		);
		const { screen, fill, submit } = await setup(change);
		await fill();
		await submit();
		await vi.waitFor(() => expect(change).toHaveBeenCalled());
		session.apply({ status: 'signed_out' });
		session.apply({ status: 'signed_in', email });
		answer();
		await vi.waitFor(() =>
			expect(screen.getByRole('button', SUBMIT).element()).not.toHaveAttribute('aria-busy', 'true')
		);
		await new Promise((resolve) => setTimeout(resolve, 20));
		expect(session.email).toBe(email);
		expect(session.expired).toBe(false);
		expect(navigation.invalidateAll).not.toHaveBeenCalled();
	});

	it('asks to reauthenticate when the backend does, and Cancel leaves the form as it was', async () => {
		const change = vi.fn<Change>(async () => {
			throw reauthRequired();
		});
		const { screen, current, next, fill, submit } = await setup(change);
		await fill();
		await submit();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(false);
		await expect
			.element(screen.getByRole('button', SUBMIT))
			.not.toHaveAttribute('aria-disabled', 'true');
		expect(screen.getByRole('alert').elements()).toHaveLength(0);
		expect(screen.getByRole('status').elements()).toHaveLength(0);
		await expect.element(current).toHaveValue(CURRENT);
		await expect.element(next).toHaveValue(NEXT);
		expect(change).toHaveBeenCalledTimes(1);
	});

	it('sends the call again after the player reauthenticates', async () => {
		const change = vi
			.fn<Change>()
			.mockRejectedValueOnce(reauthRequired())
			.mockResolvedValueOnce(undefined);
		const { screen, fill, submit } = await setup(change);
		await fill();
		await submit();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(true);
		await expect.poll(() => textOf(screen.getByRole('status'))).toContain(DONE);
		expect(change).toHaveBeenCalledTimes(2);
	});

	it('keeps the player signed in when a reauthentication is refused again', async () => {
		const change = vi.fn<Change>(async () => {
			throw reauthRequired();
		});
		const { screen, fill, submit } = await setup(change);
		await fill();
		await submit();
		await vi.waitFor(() => expect(reauthPrompt.request).not.toBeNull());
		reauthPrompt.settle(true);
		await expect.poll(() => textOf(screen.getByRole('alert'))).toMatch(/couldn't confirm/);
		expect(session.status).toBe('signed_in');
		expect(navigation.invalidateAll).not.toHaveBeenCalled();
	});
});
