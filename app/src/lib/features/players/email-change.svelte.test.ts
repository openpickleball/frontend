import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page, userEvent } from 'vitest/browser';
import { AppError, toAppError } from '#lib/api/index.js';
import { buildCode, type PlayerCode } from '#lib/domain/index.js';
import { ReauthPrompt, reauthPrompt, session } from '#lib/features/auth/index.js';
import type { EmailChangeDeps } from './email-change.svelte.js';
import { myCode } from './my-code.svelte.js';
import ProfileDetails from './profile-details.svelte';
import type { MyProfile } from './types.js';

// Made-up details and addresses.
const PROFILE: MyProfile = {
	displayName: 'Fern Mock',
	nameLocked: false,
	birthMonth: 3,
	birthYear: 1990,
	genderDivision: 'womens',
	city: 'Zorvale',
	region: 'Quenmarch',
	estimatedRating: null,
	picture: null,
	pictureUploadAllowed: false
};
const ME = 'fern@example.com';
const NEW = 'fern.new@example.net';
const CODE = buildCode('player', '4RWN8TQ') as PlayerCode;

function appError(overrides: Partial<ConstructorParameters<typeof AppError>[0]>): AppError {
	return new AppError({
		kind: 'validation',
		status: 400,
		code: 'x',
		message: 'Something went wrong.',
		fields: {},
		...overrides
	});
}

/** The backend's 401 for an account with an app: the password is listed, though it is not enough. */
function twoFactor401(): AppError {
	return toAppError(
		{
			status: 401,
			data: {
				flows: [
					{ id: 'reauthenticate' },
					{ id: 'mfa_reauthenticate', types: ['recovery_codes', 'totp'] }
				]
			},
			meta: { is_authenticated: true }
		},
		new Response(null, { status: 401 })
	);
}

async function setup(emailDeps: Partial<EmailChangeDeps> = {}) {
	const screen = await render(ProfileDetails, {
		deps: { fetchMyProfile: async () => PROFILE },
		emailDeps: { fetchPending: async () => null, ...emailDeps }
	});
	return screen;
}

const changeButton = () => page.getByRole('button', { name: 'Change email' });
const field = () => page.getByRole('textbox', { name: 'New email' });
const sendButton = () => page.getByRole('button', { name: /^Send/ });

beforeEach(() => {
	session.apply({ status: 'signed_in', email: ME });
	myCode.reset();
	myCode.code = CODE;
	myCode.status = 'ready';
});

afterEach(() => {
	if (reauthPrompt.request) reauthPrompt.settle(false);
	myCode.reset();
	session.reset();
});

describe('Change email', () => {
	it('opens the form with the field focused, and Cancel closes it and returns focus', async () => {
		await setup();
		await changeButton().click();
		await expect.element(field()).toHaveFocus();
		await expect.element(page.getByRole('group', { name: 'Change email' })).toBeVisible();
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(field()).not.toBeInTheDocument();
		await expect.element(changeButton()).toHaveFocus();
	});

	it('sends the new address with Enter, then shows the pending change with focus on it', async () => {
		const request = vi.fn(async (email: string) => email);
		await setup({ request });
		await changeButton().click();
		await userEvent.keyboard(` ${NEW.toUpperCase()} `.trimStart());
		await userEvent.keyboard('{Enter}');
		await expect.element(page.getByText(`Waiting for you to confirm ${NEW}`)).toBeVisible();
		expect(request).toHaveBeenCalledExactlyOnceWith(NEW);
		await expect
			.element(page.getByText(`Until then you still sign in with ${ME}.`, { exact: false }))
			.toBeVisible();
		await expect.element(field()).not.toBeInTheDocument();
		await expect.element(changeButton()).not.toBeInTheDocument();
		expect(document.activeElement?.textContent).toContain('Waiting for you to confirm');
	});

	it('says what happens and what stays true, with no claim about the address being free', async () => {
		await setup();
		await changeButton().click();
		const text = document.body.textContent ?? '';
		expect(text).toContain('We may ask you to confirm it');
		expect(text).toContain('your other devices stay signed in');
		expect(text).toContain('we email your current address');
		expect(text).not.toMatch(/already (used|taken|in use)/i);
	});

	it('shows a pending change found on load, with Send the link again and Cancel the change', async () => {
		const resend = vi.fn(async () => true);
		await setup({ fetchPending: async () => NEW, resend });
		await expect.element(page.getByText(`Waiting for you to confirm ${NEW}`)).toBeVisible();
		await expect.element(changeButton()).not.toBeInTheDocument();
		await page.getByRole('button', { name: 'Send the link again' }).click();
		expect(resend).toHaveBeenCalledExactlyOnceWith(NEW);
		await expect.element(page.getByText(`We sent the link again to ${NEW}.`)).toBeVisible();
	});

	it('cancels the change and puts focus back on Change email', async () => {
		const cancel = vi.fn(async () => {});
		await setup({ fetchPending: async () => NEW, cancel });
		await page.getByRole('button', { name: 'Cancel the change' }).click();
		await expect.element(changeButton()).toHaveFocus();
		expect(cancel).toHaveBeenCalledExactlyOnceWith(NEW);
		await expect.element(page.getByText(/Change cancelled/)).toBeVisible();
	});

	it('shows the backend message under the field and keeps the form open', async () => {
		await setup({
			request: async () => {
				throw appError({ fields: { email: ['Enter a valid email address.'] } });
			}
		});
		await changeButton().click();
		await userEvent.keyboard(NEW);
		await sendButton().click();
		await expect.element(page.getByText('Enter a valid email address.')).toBeVisible();
		await expect.element(field()).toHaveFocus();
		await expect.element(field()).toBeInvalid();
	});

	it('refuses the current address before sending', async () => {
		const request = vi.fn(async (email: string) => email);
		await setup({ request });
		await changeButton().click();
		await userEvent.keyboard(ME);
		await sendButton().click();
		await expect
			.element(page.getByText("That's the address you sign in with now. Enter a different one."))
			.toBeVisible();
		expect(request).not.toHaveBeenCalled();
	});

	it('says to wait after a 429', async () => {
		await setup({
			request: async () => {
				throw appError({ kind: 'throttled', status: 429 });
			}
		});
		await changeButton().click();
		await userEvent.keyboard(NEW);
		await sendButton().click();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent('Too many tries. Try again in a minute.');
	});

	it('says only that the change failed when the backend refuses with add_email_blocked', async () => {
		await setup({
			request: async () => {
				throw appError({
					code: 'add_email_blocked',
					message:
						'You cannot add an email address to an account protected by two-factor authentication.',
					fieldCodes: { email: ['add_email_blocked'] }
				});
			}
		});
		await changeButton().click();
		await userEvent.keyboard(NEW);
		await sendButton().click();
		await expect
			.element(page.getByRole('alert'))
			.toHaveTextContent("We couldn't change your email. Try again.");
		expect(document.body.textContent).not.toMatch(/two-factor/i);
	});

	it('opens the same form with two-factor on, and says nothing of two-factor', async () => {
		session.mfaEnrolled = true;
		await setup();
		await changeButton().click();
		await expect.element(field()).toHaveFocus();
		await expect.element(page.getByRole('group', { name: 'Change email' })).toBeVisible();
		await expect.element(sendButton()).toBeVisible();
		expect(document.body.textContent).not.toMatch(/two-factor/i);
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(changeButton()).toHaveFocus();
	});

	it('asks for a code with no password step, and keeps the address on Cancel', async () => {
		session.mfaEnrolled = true;
		const request = vi.fn(async (): Promise<string> => {
			throw twoFactor401();
		});
		await setup({ request });
		await render(ReauthPrompt);
		await changeButton().click();
		await userEvent.keyboard(NEW);
		await sendButton().click();
		const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
		await expect.element(prompt.getByLabelText('Code from your app')).toHaveFocus();
		expect(prompt.getByLabelText('Password', { exact: true }).query()).toBeNull();
		expect(prompt.getByRole('button', { name: 'Use your password instead' }).query()).toBeNull();
		await expect.element(prompt.getByRole('button', { name: 'Use a recovery code' })).toBeVisible();

		await prompt.getByRole('button', { name: 'Cancel' }).click();
		await expect.element(prompt).not.toBeInTheDocument();
		await expect.element(field()).toHaveValue(NEW);
		await expect.element(page.getByText(/Waiting for you to confirm/)).not.toBeInTheDocument();
		expect(request).toHaveBeenCalledTimes(1);
	});
});
