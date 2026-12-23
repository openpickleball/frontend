/**
 * A visitor who opens a player's link (frontend#896) may have to sign up first. Sign in and Create
 * account keep the profile in `next`, and Check your email says how to get to it: the emailed link
 * opens without it. Made-up codes and addresses only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page as appPage } from '$app/state';
import { buildCode } from '#lib/domain/index.js';
import { ProviderCallback, session } from '#lib/features/auth/index.js';
import Login from './+page.svelte';
import Signup from '../signup/+page.svelte';

vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/account/login') } }));

// One type for both, for the tables below.
const LoginPage = Login as Component;
const SignupPage = Signup as Component;

const CODE = buildCode('player', 'QQQ7777');
const PROFILE = `/players/${CODE}`;
const KEPT = `?next=${encodeURIComponent(PROFILE)}`;
const INVITE = `/organizer/invites/${'made-up_key'.padEnd(43, '0')}`;
const LINE =
	"To see the player's profile, come back to this page to sign in. You can also open their link again.";

const arriveWith = (next: string) => {
	(appPage.url as URL).search = `?${new URLSearchParams({ next })}`;
};
const pending = () => session.apply({ status: 'pending_verification' }, 'new.player@example.com');
/** The session ended while the app was open. */
const expired = () => {
	session.apply({ status: 'signed_in', email: 'quill@example.com' });
	session.expire(session.mark());
};

beforeEach(() => session.apply({ status: 'signed_out' }));
afterEach(() => {
	session.reset();
	(appPage.url as URL).search = '';
});

describe.each([
	['as the link has it', PROFILE],
	['typed in another way, with a query', `/players/${CODE.toLowerCase()}?next=//evil.example`]
])('a profile in next, %s', (_, next) => {
	beforeEach(() => arriveWith(next));

	it.each([
		['Sign in to Create account', LoginPage, 'Create account', '/account/signup'],
		['Create account to Sign in', SignupPage, 'Sign in', '/account/login']
	])('goes along from %s', async (_, Page, name, path) => {
		const screen = await render(Page);
		await expect
			.element(screen.getByRole('link', { name, exact: true }))
			.toHaveAttribute('href', path + KEPT);
		expect(screen.getByText(LINE).elements()).toHaveLength(0);
	});

	it('goes along from Check your email, which says how to get to it', async () => {
		pending();
		const screen = await render(SignupPage);
		await expect
			.element(screen.getByRole('link', { name: 'Go to sign in' }))
			.toHaveAttribute('href', `/account/login${KEPT}`);
		await expect.element(screen.getByText(LINE, { exact: true })).toBeVisible();
	});
});

it('Check your email says it after a sign-up with a provider too', async () => {
	pending();
	const screen = await render(ProviderCallback, { search: new URLSearchParams({ next: PROFILE }) });
	await expect.element(screen.getByText(LINE, { exact: true })).toBeVisible();
});

it.each(['/matches', INVITE, `${PROFILE}/insights`, '//evil.example/players/x'])(
	'Check your email does not say it for next %s',
	async (next) => {
		arriveWith(next);
		pending();
		const screen = await render(SignupPage);
		await expect.element(screen.getByText('new.player@example.com')).toBeVisible();
		expect(screen.getByText(LINE).elements()).toHaveLength(0);
	}
);

describe('after a session that ended here', () => {
	it('Create account leaves the last player’s profile behind', async () => {
		arriveWith(PROFILE);
		expired();
		const screen = await render(LoginPage);
		await expect.element(screen.getByText('You were signed out.')).toBeVisible();
		await expect
			.element(screen.getByRole('link', { name: 'Create account' }))
			.toHaveAttribute('href', '/account/signup');
	});

	it('an invite still goes along', async () => {
		arriveWith(INVITE);
		expired();
		const screen = await render(LoginPage);
		await expect
			.element(screen.getByRole('link', { name: 'Create account' }))
			.toHaveAttribute('href', `/account/signup?next=${encodeURIComponent(INVITE)}`);
	});
});

it('after a sign out here, Create account leaves the profile behind, and nothing says why', async () => {
	arriveWith(PROFILE);
	const before = await render(LoginPage);
	await expect.element(before.getByRole('heading', { name: 'Sign in' })).toBeVisible();
	const plain = before.container.innerText;
	await before.unmount();
	session.markSignedOut();
	const screen = await render(LoginPage);
	await expect
		.element(screen.getByRole('link', { name: 'Create account' }))
		.toHaveAttribute('href', '/account/signup');
	expect(screen.container.innerText).toBe(plain);
});
