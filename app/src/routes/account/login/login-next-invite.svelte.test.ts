/**
 * An invited player (frontend#517, frontend#518) may have to sign up first. The account pages keep the invite in
 * `next`, and say that its email opens it again: the link that verifies an email may be opened on
 * another device. Made-up addresses and keys only.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Component } from 'svelte';
import { render } from 'vitest-browser-svelte';
import { page as appPage } from '$app/state';
import { session } from '#lib/features/auth/index.js';
import Login from './+page.svelte';
import Signup from '../signup/+page.svelte';

vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/account/login') } }));

// One type for both, for the tables below.
const LoginPage = Login as Component;
const SignupPage = Signup as Component;

const KEY = 'made-up_key'.padEnd(43, '0');
const AGAIN =
	'Your invite is not lost: once you are signed in, you can open it again from its email.';

const arriveWith = (next: string) => {
	(appPage.url as URL).search = `?${new URLSearchParams({ next })}`;
};
const pending = () => session.apply({ status: 'pending_verification' }, 'new.player@example.com');

beforeEach(() => session.apply({ status: 'signed_out' }));
afterEach(() => {
	session.reset();
	(appPage.url as URL).search = '';
});

describe.each([`/organizer/invites/${KEY}`, `/clubs/invites/${KEY}`])('%s in next', (invite) => {
	const KEPT = `?next=${encodeURIComponent(invite)}`;
	beforeEach(() => arriveWith(invite));

	it.each([
		['Sign in to Create account', LoginPage, 'Create account', '/account/signup'],
		['Create account to Sign in', SignupPage, 'Sign in', '/account/login']
	])('goes along from %s', async (_, Page, name, path) => {
		const screen = await render(Page);
		await expect
			.element(screen.getByRole('link', { name, exact: true }))
			.toHaveAttribute('href', `${path}${KEPT}`);
		expect(screen.getByText(AGAIN).elements()).toHaveLength(0);
	});

	it('goes along from Check your email, which says that its email opens it too', async () => {
		pending();
		const screen = await render(SignupPage);
		await expect
			.element(screen.getByRole('link', { name: 'Go to sign in' }))
			.toHaveAttribute('href', `/account/login${KEPT}`);
		await expect.element(screen.getByText(AGAIN, { exact: true })).toBeVisible();
	});

	it("is in Sign in's notice about the email link", async () => {
		pending();
		const screen = await render(LoginPage);
		await expect.element(screen.getByText(AGAIN, { exact: true })).toBeVisible();
	});
});

describe('with no invite', () => {
	it.each([
		['Check your email', SignupPage],
		["Sign in's notice", LoginPage]
	])('%s says nothing of one', async (_, Page) => {
		arriveWith('/matches');
		pending();
		const screen = await render(Page);
		await expect.element(screen.getByText('new.player@example.com')).toBeVisible();
		expect(screen.getByText(AGAIN).elements()).toHaveLength(0);
	});
});
