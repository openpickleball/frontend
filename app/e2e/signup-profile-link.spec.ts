import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, ORGANIZER_EMAIL, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, fillSignup, signOut, submitSignIn } from './helpers';

// A visitor with no account opens a player's link and creates one (frontend#896). Runs against
// PUBLIC_API_MOCK=all. The mock backend keeps its state per tab, so the emailed link can't be opened
// in a second tab: the key is used from inside the page that waits, as another tab would.
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const PROFILE = `/players/${oren.code}`;
const NEXT = `?next=${encodeURIComponent(PROFILE)}`;
const EMAIL = 'new.player@example.com';
const PASSWORD = 'a-long-enough-pass';
const LINE =
	"To see the player's profile, come back to this page to sign in. You can also open their link again.";

const link = (page: Page, name: string) => page.getByRole('link', { name, exact: true });
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

/** From the link to Check your email. */
async function signUpFrom(page: Page, address: string, next: string, email = EMAIL) {
	await page.goto(address);
	await expect(h1(page, 'Welcome to OPEN')).toBeVisible();
	await link(page, 'Create account').click();
	await expect(page).toHaveURL(`/account/signup${next}`);
	await fillSignup(page, email, PASSWORD);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(h1(page, 'Check your email')).toBeVisible();
}

const verifyKey = (page: Page) =>
	page.evaluate(
		(to) =>
			window.__openMock!.mail().findLast((sent) => sent.to === to && sent.kind === 'verify_email')!
				.key!,
		EMAIL
	);

/** Verify the email while this tab stays where it is. */
async function verifyElsewhere(page: Page) {
	const key = await verifyKey(page);
	const status = await page.evaluate(async (key) => {
		const token = document.cookie.match(/csrftoken=([^;]+)/)?.[1] ?? '';
		const response = await fetch('/_allauth/browser/v1/auth/email/verify', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json', 'X-CSRFToken': token },
			body: JSON.stringify({ key })
		});
		return response.status;
	}, key);
	// Verified, and still signed out.
	expect(status).toBe(401);
}

test('a new player signs up from a profile link and lands on that profile', async ({ page }) => {
	await signUpFrom(page, PROFILE, NEXT);
	await expect(page.getByText(LINE, { exact: true })).toBeVisible();
	await expectNoAxeViolations(page);
	await verifyElsewhere(page);
	await link(page, 'Go to sign in').click();
	await expect(page).toHaveURL(`/account/login${NEXT}`);
	await submitSignIn(page, EMAIL, PASSWORD);
	await expect(page).toHaveURL(PROFILE);
	await expect(h1(page, 'Oren Quill')).toBeVisible();
});

test("the emailed link's own Sign in ends on Home, since the link can't carry the profile", async ({
	page
}) => {
	await signUpFrom(page, PROFILE, NEXT);
	await page.goto(`/account/verify-email/${await verifyKey(page)}`);
	await expect(h1(page, 'Email verified')).toBeVisible();
	await link(page, 'Sign in').click();
	await expect(page).toHaveURL('/account/login');
	await submitSignIn(page, EMAIL, PASSWORD);
	await expect(page).toHaveURL('/');
});

test('Check your email is the same for a new and a taken address, and for a code nobody has', async ({
	page
}) => {
	const nobody = `/players/${buildCode('player', 'QQQ7777')}`;
	const seen: string[] = [];
	for (const [address, email] of [
		[PROFILE, EMAIL],
		[PROFILE, VERIFIED_EMAIL],
		[nobody, EMAIL]
	]) {
		await page.goto('/account/login');
		await expect(h1(page, 'Sign in')).toBeVisible();
		await page.evaluate(() => window.__openMock!.reset());
		await signUpFrom(page, address, `?next=${encodeURIComponent(address)}`, email);
		await expect(page.getByText(LINE, { exact: true })).toBeVisible();
		seen.push((await page.getByRole('main').innerText()).replaceAll(email, '(address)'));
	}
	expect(new Set(seen).size).toBe(1);
});

test('going back and forth between Sign in and Create account keeps it, and so does Back', async ({
	page
}) => {
	// Lower case and a query: only the address built from the code goes along.
	await page.goto(`/players/${oren.code.toLowerCase()}?next=//evil.example`);
	await link(page, 'Create account').click();
	await expect(page).toHaveURL(`/account/signup${NEXT}`);
	await link(page, 'Sign in').click();
	await expect(page).toHaveURL(`/account/login${NEXT}`);
	await page.goBack();
	await expect(page).toHaveURL(`/account/signup${NEXT}`);
	await link(page, 'Sign in').click();
	// Create account has an Email field too.
	await expect(h1(page, 'Sign in')).toBeVisible();
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(PROFILE);
});

test('an address on another site is not carried to Create account', async ({ page }) => {
	for (const next of [
		`https://evil.example${PROFILE}`,
		`//evil.example${PROFILE}`,
		`/\\evil.example${PROFILE}`,
		`/..//evil.example${PROFILE}`,
		'/players/%2F%2Fevil.example'
	]) {
		await page.goto(`/account/login?next=${encodeURIComponent(next)}`);
		await link(page, 'Create account').click();
		await expect(page).toHaveURL('/account/signup');
	}
});

test('a sign out on the profile leaves it behind for the next account', async ({ page }) => {
	await page.goto(PROFILE);
	await link(page, 'Sign in').click();
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(h1(page, 'Oren Quill')).toBeVisible();
	await signOut(page);
	await expect(page).toHaveURL('/account/login');
	await expect(link(page, 'Create account')).toHaveAttribute('href', '/account/signup');
	await submitSignIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL('/');
});

test('after a session that ended on a profile, Create account starts afresh', async ({ page }) => {
	await page.goto(PROFILE);
	await link(page, 'Sign in').click();
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(h1(page, 'Oren Quill')).toBeVisible();
	await page.evaluate(() => window.__openMock!.reset());
	await link(page, 'Insights').click();
	await expect(page.getByText('You were signed out.')).toBeVisible();
	await link(page, 'Create account').click();
	await expect(page).toHaveURL('/account/signup');
});
