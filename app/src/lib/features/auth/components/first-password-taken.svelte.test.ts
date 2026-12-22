/**
 * The account got a password in another tab while this one still offers to set the first (review
 * finding 4, frontend#765). Made-up data only.
 */
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { AppError } from '#lib/api/index.js';
import { session } from '../session.svelte.js';
import ChangePasswordForm from './change-password-form.svelte';

vi.mock('$app/navigation', () => ({ goto: vi.fn(), invalidateAll: vi.fn() }));

const EMAIL = 'tamsin.vale@example.com';
const PASSWORD = 'a-fresh-mock-pass-42';

/** What the backend says about the account now. Null: no answer. */
let hasPassword: boolean | null;

beforeEach(() => {
	hasPassword = false;
	session.apply({ status: 'signed_in', email: EMAIL, passwordless: true });
	session.mfaEnrolled = true;
	vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
		const url = input instanceof Request ? input.url : String(input);
		if (!url.endsWith('/auth/session') || hasPassword === null) throw new TypeError('offline');
		return Response.json({
			status: 200,
			data: { user: { email: EMAIL, has_usable_password: hasPassword } },
			meta: { is_authenticated: true }
		});
	});
});
afterEach(() => {
	vi.restoreAllMocks();
	session.reset();
});

/** The backend's 400 for a first password on an account that has one. `then`: what it says next. */
const refuses = (then: boolean | null) =>
	vi.fn(async () => {
		hasPassword = then;
		throw new AppError({
			kind: 'validation',
			status: 400,
			code: 'required',
			message: 'Please check the highlighted fields.',
			fields: { current_password: ['This field is required.'] }
		});
	});

async function submit(changePassword: () => Promise<void>) {
	const screen = await render(ChangePasswordForm, { deps: { changePassword } });
	await screen.getByLabelText('New password', { exact: true }).fill(PASSWORD);
	await screen.getByLabelText('Confirm new password', { exact: true }).fill(PASSWORD);
	await screen.getByRole('button', { name: 'Set password' }).click();
	return screen;
}

async function asksForIt(screen: Awaited<ReturnType<typeof submit>>) {
	const current = screen.getByLabelText('Current password', { exact: true });
	await expect.element(current).toHaveFocus();
	await expect.element(screen.getByText(/has a password now/)).toBeVisible();
	await expect
		.element(screen.getByLabelText('New password', { exact: true }))
		.toHaveValue(PASSWORD);
	await expect
		.element(screen.getByLabelText('Confirm new password', { exact: true }))
		.toHaveValue(PASSWORD);
}

it('asks for the current password after the refusal, and keeps the new one', async () => {
	await asksForIt(await submit(refuses(true)));
});

it('asks for it before it sends anything, when the session says so already', async () => {
	const change = vi.fn(async () => {});
	hasPassword = true;
	await asksForIt(await submit(change));
	expect(change).not.toHaveBeenCalled();
});

it.each([
	['the session still says there is none', false],
	['the session can not be read', null]
])('says that it did not work when %s', async (_, then) => {
	const screen = await submit(refuses(then));
	await expect
		.element(screen.getByRole('alert'))
		.toHaveTextContent("We couldn't set your password. Reload the page and try again.");
});
