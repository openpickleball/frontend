import type { Page } from '@playwright/test';
import {
	LINK_HANDLES,
	MOCK_KEYS,
	MOCK_PASSWORD,
	PLAYERS,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { accountRow, clientNav, loseSignOut, openAccountMenu, signIn } from './helpers';

// Between two tries to sign out (frontend#652): a page that was loaded early does not open, and the
// place to go on to after the next sign in is kept. Made-up players and keys only.

const SIGN_OUT = '/account/sign-out';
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
const wordmark = (page: Page) =>
	page.getByRole('banner').getByRole('link', { name: /OPEN/ }).first();

/** Hover a link, and wait until the page behind it was loaded early. */
async function loadEarly(page: Page, link: ReturnType<typeof wordmark>) {
	await page.mouse.move(0, 400);
	await link.hover();
	await page.waitForTimeout(500);
	await page.waitForLoadState('networkidle');
}

async function expectStillHere(page: Page) {
	// The page that opens by mistake takes a moment to show.
	await page.waitForTimeout(500);
	await expect(page).toHaveURL(SIGN_OUT);
	await expect(unsure(page)).toBeVisible();
	const html = await page.content();
	for (const value of [TAMSIN.displayName, TAMSIN.code, VERIFIED_EMAIL]) {
		expect(html.includes(value)).toBe(false);
	}
}

for (const [name, hovered] of [
	['the wordmark', wordmark],
	['Stay signed in', (page: Page) => page.getByRole('link', { name: 'Stay signed in' })]
] as const) {
	test(`a page loaded early from ${name} does not open after a lost try`, async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await loseSignOut(page);
		await openAccountMenu(page);
		await accountRow(page, 'Sign out').click();
		await expect(unsure(page)).toBeVisible();
		await page.reload();
		await expect(still(page)).toBeVisible();
		await loadEarly(page, hovered(page));
		const back = await loseSignOut(page);
		await signOut(page).click();
		await expect(unsure(page)).toBeFocused();
		await back();
		await wordmark(page).click();
		await expectStillHere(page);
	});
}

test('a page loaded early does not open after a lost sign out on the consent page', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(CONSENT);
	await expect(signOut(page)).toBeVisible();
	await loadEarly(page, wordmark(page));
	const back = await loseSignOut(page);
	await signOut(page).click();
	await expect(unsure(page)).toBeFocused();
	await again(page).click();
	await expect(unsure(page)).toBeFocused();
	await back();
	await wordmark(page).click();
	await expectStillHere(page);
});

for (const [what, address, next] of [
	['an invite', INVITE, INVITE],
	['the authorize address', `/link/continue${nextOf(AUTHORIZE)}`, AUTHORIZE]
]) {
	for (const way of ['the wordmark', 'the back button']) {
		test(`${way} keeps ${what} for the sign in after a try that works`, async ({ page }) => {
			await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
			await clientNav(page, address);
			await expect(signOut(page)).toBeVisible();
			const back = await loseSignOut(page);
			await signOut(page).click();
			await expect(page).toHaveURL(`${SIGN_OUT}${nextOf(next)}`);
			await expect(unsure(page)).toBeVisible();
			if (way === 'the wordmark') await wordmark(page).click();
			else await page.goBack();
			await page.waitForTimeout(500);
			await expect(unsure(page)).toBeVisible();
			// In the address too, so a reload here keeps it.
			await expect(page).toHaveURL(`${SIGN_OUT}${nextOf(next)}`);
			await back();
			await again(page).click();
			await expect(signInTitle(page)).toBeVisible();
			expect(new URL(page.url()).searchParams.get('next')).toBe(next);
		});
	}
}
