import type { BrowserContext, Page } from '@playwright/test';
import { LINK_HANDLES, MOCK_KEYS, MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { accountRow, clientNav, loseSignOut, openAccountMenu, signIn } from './helpers';

// Leaving for another page while a sign out is still under way, and then it is lost (frontend#652).
// The page that opens must be the one that says so. Made-up players and keys only.

const SIGN_OUT = '/account/sign-out';
const INVITE = `/organizer/invites/${MOCK_KEYS.organizerInvite}`;
const NEXT = `?next=${encodeURIComponent(INVITE)}`;

const unsure = (page: Page) =>
	page.getByRole('alert').filter({ hasText: "We couldn't confirm that you're signed out." });
const still = (page: Page) =>
	page.getByRole('alert').filter({ hasText: "You're still signed in." });
const signOut = (page: Page) => page.getByRole('button', { name: 'Sign out', exact: true });
const wordmark = (page: Page) =>
	page.getByRole('banner').getByRole('link', { name: /OPEN/ }).first();

/** Signing out gets no answer, and only after `lose`. */
async function slowSignOut(page: Page) {
	await page.evaluate(() => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const method = input instanceof Request ? input.method : init?.method;
			if (method !== 'DELETE') return real(input, init);
			await new Promise<void>((resolve) => {
				addEventListener('made-up-lose', () => resolve(), { once: true });
			});
			throw new TypeError('made-up lost connection');
		};
	});
	return () => page.evaluate(() => dispatchEvent(new Event('made-up-lose')));
}

/** The code of every page not loaded yet waits until `release`. Returns how many wait, too. */
async function holdCode(context: BrowserContext) {
	let open = () => {};
	let held = 0;
	const released = new Promise<void>((resolve) => (open = resolve));
	await context.route(/\/_app\/immutable\/.*\.js$/, async (route) => {
		held += 1;
		await released;
		await route.continue();
	});
	return { release: () => open(), held: () => held };
}

/** On the sign-out page after a lost sign out on `from` and a reload: the player is still signed in. */
async function stillSignedIn(page: Page, from: string) {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	if (from !== '/') await clientNav(page, from);
	await expect(page).toHaveURL(from);
	await page.waitForLoadState('networkidle');
	await loseSignOut(page);
	// An invite has its own Sign out, and no account menu.
	if (from === INVITE) await signOut(page).click();
	else {
		await openAccountMenu(page);
		await accountRow(page, 'Sign out').click();
	}
	await expect(unsure(page)).toBeVisible();
	await page.reload();
	await expect(still(page)).toBeVisible();
	await page.waitForLoadState('networkidle');
}

const back = (page: Page) => page.goBack({ waitUntil: 'commit' });
const ways: [string, string, (page: Page) => Promise<unknown>][] = [
	['Settings, from the back button', '/settings', back],
	['Notifications, from the back button', '/notifications', back],
	['Home, from the back button', '/', back],
	['Home, from the wordmark', '/', (page) => wordmark(page).click()],
	[
		'Home, from Stay signed in',
		'/',
		(page) => page.getByRole('link', { name: 'Stay signed in' }).click()
	]
];
for (const [what, from, go] of ways) {
	test(`a lost try stops a page that is still opening: ${what}`, async ({ page, context }) => {
		await stillSignedIn(page, from);
		const code = await holdCode(context);
		const lose = await slowSignOut(page);
		await signOut(page).click();
		await go(page);
		await expect.poll(code.held).toBeGreaterThan(0);
		await lose();
		await expect(unsure(page)).toBeVisible();
		code.release();
		// A page that opens by mistake takes a moment to show.
		await page.waitForTimeout(1000);
		await expect(page).toHaveURL(SIGN_OUT);
		await expect(unsure(page)).toBeVisible();
		await expect(unsure(page)).toBeFocused();
		await page.reload();
		await expect(still(page)).toBeVisible();
	});
}

test('a page that opened before the try was lost gives way to the notice, with the invite', async ({
	page
}) => {
	await stillSignedIn(page, INVITE);
	const lose = await slowSignOut(page);
	await signOut(page).click();
	await wordmark(page).click();
	await expect(page).toHaveURL('/');
	await lose();
	await expect(unsure(page)).toBeFocused();
	await expect(page).toHaveURL(`${SIGN_OUT}${NEXT}`);
});

test('a page that opens slowly from the consent page does not open after a lost sign out', async ({
	page,
	context
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(`/link/consent?request=${LINK_HANDLES.platform}`);
	await expect(signOut(page)).toBeVisible();
	await page.waitForLoadState('networkidle');
	const code = await holdCode(context);
	const lose = await slowSignOut(page);
	await signOut(page).click();
	await wordmark(page).click();
	await expect.poll(code.held).toBeGreaterThan(0);
	await lose();
	await expect(unsure(page)).toBeVisible();
	code.release();
	await page.waitForTimeout(1000);
	await expect(page).toHaveURL('/link/consent');
	await expect(unsure(page)).toBeVisible();
});
