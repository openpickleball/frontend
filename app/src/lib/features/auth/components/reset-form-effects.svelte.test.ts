/**
 * What a password reset does besides the password (review finding 9, frontend#765), and how to
 * connect a provider again after it (frontend#849): the same words for every account, so they say
 * nothing about this one. Made-up data only.
 */
import { beforeEach, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { offeredProviders } from '../provider-sign-in.js';
import { checkResetKey, resetPassword } from '../services.js';
import ResetForm from './reset-form.svelte';

vi.mock('../services.js', async (original) => ({
	...(await original<typeof import('../services.js')>()),
	checkResetKey: vi.fn(),
	resetPassword: vi.fn()
}));
vi.mock('../provider-sign-in.js', () => ({ offeredProviders: vi.fn() }));

/** Any line about accounts at a provider, before saving or after it. */
const ACCOUNTS = /accounts you connected|also sign in with|connected, you can/;
const BEFORE =
	'It may also disconnect accounts you connected to sign in with. You can connect them again after.';
const GOOGLE = { id: 'google', name: 'Google' };
const FACEBOOK = { id: 'facebook', name: 'Facebook' };
const DEVICES = /on every device/;
const PASSKEYS = /any passkeys/;

beforeEach(() => {
	vi.mocked(checkResetKey).mockReset().mockResolvedValue(true);
	vi.mocked(resetPassword).mockReset().mockResolvedValue('signed_out');
	vi.mocked(offeredProviders).mockReset().mockResolvedValue([]);
});

type Screen = Awaited<ReturnType<typeof render>>;
const save = (screen: Screen) => screen.getByRole('button', { name: 'Save new password' });
async function finish(screen: Screen) {
	await screen.getByLabelText('New password', { exact: true }).fill('a-long-enough-pass');
	await save(screen).click();
	await expect.element(screen.getByRole('heading', { name: 'Password changed' })).toBeVisible();
}

it('says before the button and after it that devices and passkeys go', async () => {
	const screen = await render(ResetForm, { key: 'abc-123' });
	await expect.element(screen.getByText(DEVICES)).toBeVisible();
	const said = screen.getByText(PASSKEYS);
	await expect.element(said).toBeVisible();
	const after = said.element().compareDocumentPosition(save(screen).element());
	expect(after & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	expect(screen.getByText(ACCOUNTS).elements()).toHaveLength(0);
	await finish(screen);
	await expect.element(screen.getByText(DEVICES)).toBeVisible();
	await expect.element(screen.getByText(PASSKEYS)).toBeVisible();
	expect(screen.getByText(ACCOUNTS).elements()).toHaveLength(0);
});

it.each([
	[
		'one provider',
		[GOOGLE],
		'Do you also sign in with Google? Sign in with your new password first. If Google is no longer connected, you can connect it again in Password and security.'
	],
	[
		'two providers',
		[GOOGLE, FACEBOOK],
		'Do you also sign in with Google or Facebook? Sign in with your new password first. If Google or Facebook is no longer connected, you can connect it again in Password and security.'
	]
])('says how to connect again after it, with %s offered', async (_, offered, note) => {
	vi.mocked(offeredProviders).mockResolvedValue(offered);
	const screen = await render(ResetForm, { key: 'abc-123' });
	await expect.element(screen.getByText(BEFORE, { exact: true })).toBeVisible();
	await finish(screen);
	const said = screen.getByText(note, { exact: true });
	await expect.element(said).toBeVisible();
	const first = screen.getByText('Sign in with your new password.', { exact: true });
	await expect.element(first).toBeVisible();
	const order = first.element().compareDocumentPosition(said.element());
	expect(order & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
	await expect.element(screen.getByText(/Haven't verified your email yet\?/)).toBeVisible();
});

it.each([
	['fails', () => Promise.reject(new Error('offline'))],
	['never answers', () => new Promise<never>(() => {})]
])('works as before when the read of the providers %s', async (_, read) => {
	vi.mocked(offeredProviders).mockImplementation(read);
	const screen = await render(ResetForm, { key: 'abc-123' });
	await expect.element(screen.getByText(PASSKEYS)).toBeVisible();
	await finish(screen);
	expect(screen.getByText(ACCOUNTS).elements()).toHaveLength(0);
});
