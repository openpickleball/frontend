import type { Page } from '@playwright/test';
import {
	AGREEMENTS_PRIVACY_EMAIL,
	LINK_HANDLES,
	MOCK_KEYS,
	MOCK_PASSWORD,
	PLAYERS,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import {
	accountRow,
	clientNav,
	loseSignOut,
	openAccountMenu,
	signIn,
	submitSignIn
} from './helpers';

// Ways around a sign out the backend did not confirm (frontend#652): a reload that gets no answer,
// the pages with a sign out of their own, and a refused call that comes first. Made-up players and keys only.

const SIGN_OUT = '/account/sign-out';
const SESSION = '/_allauth/browser/v1/auth/session';
const INVITE = `/organizer/invites/${MOCK_KEYS.organizerInvite}`;
const AUTHORIZE = '/oauth/authorize/?response_type=code&client_id=made-up&state=abc%2B%2F%3D';
const CONSENT = `/link/consent?request=${LINK_HANDLES.platform}`;
const TAMSIN = PLAYERS.find((p) => p.key === 'tamsin')!;
const nextOf = (next: string) => `?next=${encodeURIComponent(next)}`;

const unsure = (page: Page) =>
	page.getByRole('alert').filter({ hasText: "We couldn't confirm that you're signed out." });
const still = (page: Page) =>
	page.getByRole('alert').filter({ hasText: "You're still signed in." });
const again = (page: Page) => page.getByRole('button', { name: 'Try signing out again' });
const signOut = (page: Page) => page.getByRole('button', { name: 'Sign out', exact: true });
const signInTitle = (page: Page) => page.getByRole('heading', { level: 1, name: 'Sign in' });

/** From the next load on, reading the session and signing out get no answer until `back`. */
async function loseSession(page: Page) {
	await page.addInitScript((path) => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const url = new URL(input instanceof Request ? input.url : String(input), location.href);
			if (url.pathname === path) throw new TypeError('made-up lost connection');
			return real(input, init);
		};
		addEventListener('made-up-online', () => (window.fetch = real), { once: true });
	}, SESSION);
	return () => page.evaluate(() => dispatchEvent(new Event('made-up-online')));
}

/** Nothing on the page says whose account it is. */
async function expectNoAccount(page: Page) {
	const html = await page.content();
	for (const value of [TAMSIN.displayName, TAMSIN.code, VERIFIED_EMAIL]) {
		expect(html.includes(value)).toBe(false);
	}
}

const ways: [string, (page: Page) => Promise<unknown>][] = [
	['the back button', (page) => page.goBack()],
	[
		'the wordmark',
		(page) => page.getByRole('banner').getByRole('link', { name: /OPEN/ }).first().click()
	],
	['a page of the app', (page) => clientNav(page, '/matches')]
];
for (const [way, go] of ways) {
	for (const online of [false, true]) {
		test(`${way} does not get round a reload with no answer (${online ? 'connection back' : 'still offline'})`, async ({
			page
		}) => {
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await loseSignOut(page);
			await openAccountMenu(page);
			await accountRow(page, 'Sign out').click();
			await expect(unsure(page)).toBeVisible();
			const back = await loseSession(page);
			await page.reload();
			await expect(unsure(page)).toBeVisible();
			if (online) await back();
			await go(page);
			await expect(page).toHaveURL(SIGN_OUT);
			await expect(unsure(page)).toBeVisible();
			await expect(signInTitle(page)).toHaveCount(0);
			await expectNoAccount(page);
			if (!online) await back();
			await again(page).click();
			await expect(signInTitle(page)).toBeVisible();
		});
	}
}

test('the ended consent page does not say signed out after a reload with no answer', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(CONSENT);
	await expect(signOut(page)).toBeVisible();
	await loseSignOut(page);
	await signOut(page).click();
	await expect(page).toHaveURL('/link/consent');
	await expect(unsure(page)).toBeVisible();
	const back = await loseSession(page);
	await page.reload();
	await expect(unsure(page)).toBeVisible();
	await expect(page.getByText("You're signed out.", { exact: true })).toHaveCount(0);
	await back();
	await again(page).click();
	await expect(page.getByText("You're signed out.", { exact: true })).toBeVisible();
});

const pages: [string, string, string][] = [
	['an organizer invite', INVITE, INVITE],
	['the Continue page', `/link/continue${nextOf(AUTHORIZE)}`, AUTHORIZE]
];
for (const [name, address, next] of pages) {
	test(`a lost sign out on ${name} shows nothing of the account after a reload`, async ({
		page
	}) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await page.goto(address);
		await expect(signOut(page)).toBeVisible();
		await loseSignOut(page);
		await signOut(page).click();
		await expect(unsure(page)).toBeFocused();
		await expect(page).toHaveURL(`${SIGN_OUT}${nextOf(next)}`);
		await page.reload();
		await expect(still(page)).toBeVisible();
		await page.waitForLoadState('networkidle');
		await expectNoAccount(page);
		await signOut(page).click();
		await expect(signInTitle(page)).toBeVisible();
		expect(new URL(page.url()).searchParams.get('next')).toBe(next);
	});
}

test('a sign out from the terms notice keeps the invite when another call is refused first', async ({
	page
}) => {
	await page.goto(INVITE);
	await submitSignIn(page, AGREEMENTS_PRIVACY_EMAIL, MOCK_PASSWORD);
	const notice = page.getByTestId('agreements-notice');
	await expect(notice).toBeVisible();
	// The backend ended the session, and its answer to the sign out is still on the way.
	await page.evaluate((path) => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const request = new Request(input, init);
			if (request.method === 'DELETE') {
				await new Promise<void>((resolve) => {
					addEventListener('made-up-answer', () => resolve(), { once: true });
				});
			} else if (new URL(request.url).pathname === path) {
				const body = { status: 401, data: { flows: [{ id: 'login' }] }, meta: {} };
				return new Response(JSON.stringify(body), {
					status: 401,
					headers: { 'content-type': 'application/json' }
				});
			}
			return real(request);
		};
	}, SESSION);
	await notice.getByRole('button', { name: 'Sign out' }).click();
	// It asks who is signed in first.
	await page.getByRole('button', { name: 'Accept invite' }).click();
	await page.waitForTimeout(500);
	const during = new URL(page.url()).pathname;
	await page.evaluate(() => dispatchEvent(new Event('made-up-answer')));
	await expect(signInTitle(page)).toBeVisible();
	await page.waitForTimeout(500);
	await expect(page).toHaveURL(`/account/login${nextOf(INVITE)}`);
	await expect(page.getByText('You were signed out', { exact: false })).toHaveCount(0);
	// Until the sign out ended, the page stayed.
	expect(during).toBe(INVITE);
});
