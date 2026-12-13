/**
 * A player who arrives from a platform (frontend#520) may have to sign up first. The links between
 * Sign in and Create account keep `next` at the authorize address, and drop any other, as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'vitest-browser-svelte';
import { page as appPage } from '$app/state';
import { session } from '#lib/features/auth/index.js';
import LoginPage from './+page.svelte';
import SignupPage from '../signup/+page.svelte';

vi.mock('$app/state', () => ({ page: { url: new URL('http://localhost/account/login') } }));

const AUTHORIZE = '/oauth/authorize/?client_id=made-up&state=abc%2B%2F%3D';
const KEPT = `?next=${encodeURIComponent(AUTHORIZE)}`;

const arriveWith = (next: string) => {
	(appPage.url as URL).search = `?${new URLSearchParams({ next })}`;
};

beforeEach(() => session.apply({ status: 'signed_out' }));
afterEach(() => {
	session.reset();
	(appPage.url as URL).search = '';
});

describe('next at the authorize address', () => {
	beforeEach(() => arriveWith(AUTHORIZE));

	it('goes along from Sign in to Create account', async () => {
		const screen = await render(LoginPage);
		await expect
			.element(screen.getByRole('link', { name: 'Create account' }))
			.toHaveAttribute('href', `/account/signup${KEPT}`);
	});

	it('goes along from Create account to Sign in', async () => {
		const screen = await render(SignupPage);
		await expect
			.element(screen.getByRole('link', { name: 'Sign in' }))
			.toHaveAttribute('href', `/account/login${KEPT}`);
	});

	it('goes along from Check your email to Sign in', async () => {
		session.apply({ status: 'pending_verification' }, 'new.player@example.com');
		const screen = await render(SignupPage);
		await expect
			.element(screen.getByRole('link', { name: 'Go to sign in' }))
			.toHaveAttribute('href', `/account/login${KEPT}`);
	});
});

describe('any other next', () => {
	it('is not carried, as before', async () => {
		arriveWith('/matches');
		const login = await render(LoginPage);
		await expect
			.element(login.getByRole('link', { name: 'Create account' }))
			.toHaveAttribute('href', '/account/signup');
		await login.unmount();
		const signup = await render(SignupPage);
		await expect
			.element(signup.getByRole('link', { name: 'Sign in' }))
			.toHaveAttribute('href', '/account/login');
	});
});
