import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	MOCK_KEYS,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	UNVERIFIED_EMAIL,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { BREACHED_PASSWORDS } from '../src/lib/mocks/store';
import {
	fillSignup,
	fillSignupAccount,
	fillSignupDetails,
	clientNav,
	signIn,
	signOut,
	submitAgeCheck,
	submitSignIn
} from './helpers';

// Runs against PUBLIC_API_MOCK=all (see playwright.config.ts). Every test gets a new browser
// context, so the mock backend starts from its seed data each time.

type Mail = { kind: string; to: string; key: string | null };

/** What the mock backend would have emailed so far. */
async function mail(page: Page): Promise<Mail[]> {
	return page.evaluate(
		() => (window as unknown as { __openMock: { mail: () => Mail[] } }).__openMock.mail() as Mail[]
	);
}

async function keyFor(page: Page, kind: string, to: string): Promise<string> {
	let key: string | null | undefined;
	await expect
		.poll(async () => {
			key = (await mail(page)).filter((m) => m.kind === kind && m.to === to).at(-1)?.key;
			return key;
		})
		.toBeTruthy();
	return key as string;
}

test('sign up, verify the email from the link, sign in, then sign out', async ({ page }) => {
	const email = 'new.player@example.com';
	const password = 'a-long-enough-pass';

	await page.goto('/account/signup');
	await fillSignup(page, email, password);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
	await expect(page.getByText(email)).toBeVisible();
	// There is no resend button: this backend confirms by link.
	await expect(page.getByRole('button', { name: /resend|send it again/i })).toHaveCount(0);

	// The link in the email. Opening it confirms the address but does not sign anyone in.
	const key = await keyFor(page, 'verify_email', email);
	await page.goto(`/account/verify-email/${key}`);
	await expect(page.getByRole('heading', { level: 1, name: 'Email verified' })).toBeVisible();
	await page.getByRole('link', { name: 'Sign in' }).click();
	await expect(page).toHaveURL(/\/account\/login$/);

	await submitSignIn(page, email, password);
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

	// Verifying made the player from the signup details: /record has the code.
	await page.goto('/record');
	await expect(page.getByTestId('chip')).toHaveText(/^P-/);

	await signOut(page);
	// Signed out for real: a signed-in page sends us back to sign in.
	await page.goto('/record');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Frecord$/);
});

test('signing up with an address that has an account looks the same', async ({ page }) => {
	await page.goto('/account/signup');
	await fillSignup(page, VERIFIED_EMAIL, 'a-long-enough-pass');
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
	await expect(page.getByText(VERIFIED_EMAIL)).toBeVisible();
});

test('the details stay locked until the age check passes', async ({ page }) => {
	await page.goto('/account/signup');
	await fillSignupAccount(page, 'locked.player@example.com', 'a-long-enough-pass');
	const locked = [
		page.getByRole('radio', { name: 'Woman' }),
		page.getByLabel('First name'),
		page.getByRole('combobox', { name: 'City (optional)' }),
		page.getByLabel(/I agree to the Terms of Service/),
		page.getByRole('button', { name: 'Create account' })
	];
	for (const control of locked) await expect(control).toBeDisabled();

	await submitAgeCheck(page);
	await expect(page.getByRole('button', { name: 'Change' })).toBeVisible();
	for (const control of locked) await expect(control).toBeEnabled();
});

test('an under-13 birth year gets the refusal at the age check', async ({ page }) => {
	const message = "We can't create an account with these details.";
	await page.goto('/account/signup');
	await fillSignupAccount(page, 'young.player@example.com', 'a-long-enough-pass');
	await submitAgeCheck(page, String(new Date().getFullYear() - 5));
	await expect(page.locator('[data-slot="alert"]')).toHaveText(message);
	await expect(page.getByRole('button', { name: 'Change' })).toHaveCount(0);
	await expect(page.getByLabel('First name')).toBeDisabled();
	await expect(page.getByRole('button', { name: 'Create account' })).toBeDisabled();
	expect(await mail(page)).toEqual([]);

	// The session keeps refusing, as the backend does, even with an adult year. The alert from
	// the first answer reads the same, so wait for the second answer before checking it.
	await page.getByLabel('Year').fill('1990');
	const [second] = await Promise.all([
		page.waitForResponse(
			(response) =>
				response.url().endsWith('/_allauth/browser/v1/auth/signup/age-check') &&
				response.request().method() === 'POST'
		),
		page.getByRole('button', { name: 'Continue' }).click()
	]);
	expect(second.status()).toBe(400);
	expect(await second.json()).toMatchObject({ errors: [{ code: 'signup_refused' }] });
	await expect(page.locator('[data-slot="alert"]')).toHaveText(message);
	await expect(page.getByLabel('First name')).toBeDisabled();
	await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toHaveCount(0);
});

test('a password the backend refuses stays on screen 1, before About you', async ({ page }) => {
	// The client accepts this password. The backend refuses it as too common at Continue.
	await page.goto('/account/signup');
	await page.getByLabel('Email').fill('new.player@example.com');
	await page.getByLabel('Password', { exact: true }).fill('password');
	await page.getByLabel('Confirm password').fill('password');
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.getByText('This password is too common.')).toBeVisible();
	await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute(
		'aria-invalid',
		'true'
	);
	await expect(page.getByRole('heading', { level: 1, name: 'Create account' })).toBeVisible();
	await expect(page.getByRole('heading', { level: 1, name: 'About you' })).toHaveCount(0);
});

test('a city chosen from the suggestions signs up', async ({ page }) => {
	const email = 'city.player@example.com';
	await page.goto('/account/signup');
	await fillSignup(page, email, 'a-long-enough-pass', {
		city: 'Maple',
		cityOption: 'Maple Hollow, Ontario, Canada'
	});
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
	await expect(page.getByText(email)).toBeVisible();
});

test('the city suggestions fit on the screen when City is at the bottom of it', async ({
	page
}) => {
	await page.goto('/account/signup');
	await fillSignupAccount(page, 'low.city@example.com', 'a-long-enough-pass');
	await submitAgeCheck(page);
	const city = page.getByRole('combobox', { name: 'City (optional)' });
	await expect(city).toBeEnabled();

	// Scroll until City is the last thing on the screen, then tap it and type. The taps go to a
	// point and the typing to the keyboard, because a locator's own actions scroll the page first.
	const screenHeight = page.viewportSize()!.height;
	await city.evaluate((field) => {
		const gap = 16;
		const top = field.getBoundingClientRect().bottom + gap - window.innerHeight;
		window.scrollBy({ top, behavior: 'instant' });
	});
	const field = (await city.boundingBox())!;
	expect(field.y + field.height).toBeGreaterThan(screenHeight - 24);
	expect(field.y + field.height).toBeLessThanOrEqual(screenHeight);
	await page.touchscreen.tap(field.x + field.width / 2, field.y + field.height / 2);
	await expect(city).toBeFocused();
	await page.keyboard.type('River');

	const options = page.getByRole('listbox', { name: 'City suggestions' }).getByRole('option');
	await expect(options).toHaveCount(2);
	for (const option of await options.all()) {
		// The whole option shows: not cut off by the screen or by the list's own scrolling.
		// 0.99, not 1, because the browser rounds part pixels.
		await expect(option).toBeInViewport({ ratio: 0.99 });
		const box = (await option.boundingBox())!;
		expect(box.y).toBeGreaterThanOrEqual(0);
		expect(box.y + box.height).toBeLessThanOrEqual(screenHeight);
	}

	const oregon = (await page
		.getByRole('option', { name: 'Riverbend, Oregon, United States' })
		.boundingBox())!;
	await page.touchscreen.tap(oregon.x + oregon.width / 2, oregon.y + oregon.height / 2);
	await expect(city).toHaveValue('Riverbend, Oregon, United States');
});

test('signing up with City left empty works', async ({ page }) => {
	const email = 'nocity.player@example.com';
	await page.goto('/account/signup');
	await fillSignup(page, email, 'a-long-enough-pass');
	await expect(page.getByRole('combobox', { name: 'City (optional)' })).toHaveValue('');
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
	await expect(page.getByText(email)).toBeVisible();
});

test('sign in stays usable while a sign-up is waiting for its link', async ({ page }) => {
	await page.goto('/account/signup');
	await fillSignup(page, 'waiting.player@example.com', 'a-long-enough-pass');
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();

	await page.getByRole('link', { name: 'Go to sign in' }).click();
	await expect(page).toHaveURL(/\/account\/login$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
	await expect(page.getByText('waiting.player@example.com')).toBeVisible();

	// Someone with a verified account can sign in right here.
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(/\/$/);
});

test('a wrong password shows an error and stays on sign in', async ({ page }) => {
	await page.goto('/account/login');
	await submitSignIn(page, VERIFIED_EMAIL, 'not-the-password');
	await expect(page.getByRole('alert')).toContainText("That email and password don't match.");
	await expect(page).toHaveURL(/\/account\/login$/);
});

test('each sign-in before verifying says so and moves focus to the notice', async ({ page }) => {
	// The mock backend keeps its own state in the browser (`__msw-cookie-store__` and
	// `open-mock-state-v5`). Those stand in for the server, so they are left out of the check.
	const MOCK_KEYS_IN_STORAGE = ['__msw-cookie-store__', 'open-mock-state-v5'];
	const stored = () =>
		page.evaluate(
			(ignored) =>
				[
					...Object.keys(localStorage).map((key) => `local:${key}`),
					...Object.keys(sessionStorage).map((key) => `session:${key}`)
				]
					.filter((entry) => !ignored.includes(entry.slice(entry.indexOf(':') + 1)))
					.sort(),
			MOCK_KEYS_IN_STORAGE
		);
	await page.goto('/account/login');
	await expect(page.getByRole('heading', { level: 1, name: 'Sign in' })).toBeVisible();
	const before = await stored();
	for (const title of ["Your email isn't verified yet", "Your email still isn't verified"]) {
		const answer = page.waitForResponse((r) => r.url().includes('/auth/login'));
		await submitSignIn(page, UNVERIFIED_EMAIL, MOCK_PASSWORD);
		await answer;
		const notice = page.getByRole('status', { name: title });
		await expect(notice).toBeVisible();
		await expect(notice).toContainText(UNVERIFIED_EMAIL);
		await expect(notice).toContainText('at most once every 3 minutes');
		await expect(notice).toBeFocused();
	}
	await expect(page).toHaveURL(/\/account\/login$/);
	// Nothing about the attempts is kept in the browser.
	expect(await stored()).toEqual(before);
	await expectNoViolations(page);
});

test('on a short phone the focused notice is not hidden under the top bar', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 568 });
	await page.goto('/account/login');
	for (const title of ["Your email isn't verified yet", "Your email still isn't verified"]) {
		const answer = page.waitForResponse((r) => r.url().includes('/auth/login'));
		await submitSignIn(page, UNVERIFIED_EMAIL, MOCK_PASSWORD);
		await answer;
		const notice = page.getByRole('status', { name: title });
		await expect(notice).toBeFocused();
		const header = await page.locator('header').first().boundingBox();
		const box = await notice.boundingBox();
		expect(box!.y).toBeGreaterThanOrEqual(header!.y + header!.height);
	}
});

const PAUSED = 'Sign-in is paused for now.';
const BREACHED =
	'This password has shown up in a data breach, so others may know it. Choose a different one.';
const BREACHED_PASSWORD = BREACHED_PASSWORDS[0] as string;

/** Press Sign in and wait for the backend's answer, so tries never overlap. */
async function tryPassword(page: Page, password: string) {
	await page.getByLabel('Email').fill(VERIFIED_EMAIL);
	await page.getByLabel('Password', { exact: true }).fill(password);
	const answer = page.waitForResponse((r) => r.url().includes('/auth/login'));
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	await answer;
}

/** Five wrong passwords: the most the backend lets one address try in 5 minutes. */
async function lockOut(page: Page) {
	await page.goto('/account/login');
	for (let i = 0; i < 5; i += 1) {
		await tryPassword(page, 'not-the-password');
		await expect(page.getByRole('alert')).toContainText("That email and password don't match.");
	}
}

test('after five wrong passwords, sign-in is paused and a reset is offered', async ({ page }) => {
	await lockOut(page);
	await tryPassword(page, 'not-the-password');
	const alert = page.getByRole('alert');
	await expect(alert).toContainText(PAUSED);
	await expect(alert).toContainText('up to an hour');
	await expect(alert).toContainText('Reset your password to sign in right away.');
	await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeFocused();

	// The right password is refused too while paused: the backend checks the limit first.
	await tryPassword(page, MOCK_PASSWORD);
	await expect(alert).toContainText(PAUSED);
	await expect(page).toHaveURL(/\/account\/login$/);

	// The link is the next stop for the keyboard, and opens the reset page.
	await page.getByRole('button', { name: 'Sign in', exact: true }).focus();
	await page.keyboard.press('Tab');
	const reset = alert.getByRole('link', { name: 'Reset your password' });
	await expect(reset).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/account\/password\/reset$/);
});

test('a reset clears the pause, so the new password signs in at once', async ({ page }) => {
	await lockOut(page);
	await tryPassword(page, MOCK_PASSWORD);
	await expect(page.getByRole('alert')).toContainText(PAUSED);

	await page.getByRole('link', { name: 'Reset your password' }).click();
	// Wait for the reset page: sign-in has an Email field too.
	await expect(page).toHaveURL(/\/account\/password\/reset$/);
	await page.getByLabel('Email').fill(VERIFIED_EMAIL);
	await page.getByRole('button', { name: 'Send reset link' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
	const key = await keyFor(page, 'reset_password', VERIFIED_EMAIL);
	await page.goto(`/account/password/reset/key/${key}`);
	await page.getByLabel('New password', { exact: true }).fill('a-brand-new-pass-77');
	await page.getByRole('button', { name: 'Save new password' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Password changed' })).toBeVisible();
	await page.getByRole('link', { name: 'Sign in' }).click();
	await submitSignIn(page, VERIFIED_EMAIL, 'a-brand-new-pass-77');
	await expect(page).toHaveURL(/\/$/);
});

test('a breached password stays on screen 1 of sign-up, with its message', async ({ page }) => {
	await page.goto('/account/signup');
	await page.getByLabel('Email').fill('new.player@example.com');
	await page.getByLabel('Password', { exact: true }).fill(BREACHED_PASSWORD);
	await page.getByLabel('Confirm password').fill(BREACHED_PASSWORD);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(page.getByText(BREACHED)).toBeVisible();
	await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute(
		'aria-invalid',
		'true'
	);
	await expect(page.getByRole('heading', { level: 1, name: 'Create account' })).toBeVisible();
});

test('a breached password on the reset form shows its message on the field', async ({ page }) => {
	await page.goto(`/account/password/reset/key/${MOCK_KEYS.resetPassword}`);
	await page.getByLabel('New password', { exact: true }).fill(BREACHED_PASSWORD);
	await page.getByRole('button', { name: 'Save new password' }).click();
	await expect(page.getByText(BREACHED)).toBeVisible();
	await expect(page.getByLabel('New password', { exact: true })).toHaveAttribute(
		'aria-invalid',
		'true'
	);
	await expect(
		page.getByRole('heading', { level: 1, name: 'Choose a new password' })
	).toBeVisible();
});

test('keyboard focus stays on the Sign in button after a failed sign-in', async ({ page }) => {
	await page.goto('/account/login');
	await page.getByLabel('Email').fill(VERIFIED_EMAIL);
	await page.getByLabel('Password', { exact: true }).fill('not-the-password');
	const button = page.getByRole('button', { name: 'Sign in', exact: true });
	await button.focus();
	await page.keyboard.press('Enter');
	await expect(page.getByRole('alert')).toContainText("That email and password don't match.");
	await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeFocused();
});

test('the form names what is missing', async ({ page }) => {
	await page.goto('/account/login');
	await page.getByRole('button', { name: 'Sign in', exact: true }).click();
	const email = page.getByLabel('Email');
	await expect(email).toHaveAttribute('aria-invalid', 'true');
	await expect(email).toBeFocused();
	await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute(
		'aria-invalid',
		'true'
	);
});

test('a signed-out visit to a signed-in page goes to sign in, then back', async ({ page }) => {
	await page.goto('/matches');
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fmatches$/);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);
});

test('a session that ends mid-use sends the player to sign in, then back', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();

	// The backend forgets the session, as when it expires or the player signs out elsewhere.
	await page.evaluate(() =>
		(window as unknown as { __openMock: { reset: () => void } }).__openMock.reset()
	);
	await clientNav(page, '/matches');

	await expect(page).toHaveURL(/\/account\/login\?next=%2Fplayers%2F[^%]+%2Fmatches$/);
	await expect(page.getByText('You were signed out.')).toBeVisible();
	await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);

	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(/\/players\/[^/]+\/matches$/);
	await expect(page.getByText('You were signed out.')).toHaveCount(0);
});

test('next never sends the player to another site', async ({ page, baseURL }) => {
	for (const next of ['https://evil.example/', '//evil.example', '/\\evil.example']) {
		await page.goto(`/account/login?next=${encodeURIComponent(next)}`);
		await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await expect(page).toHaveURL(`${baseURL}/`);
		await signOut(page);
	}
});

test('next that cannot be opened, or hides a second slash, still ends on a real page', async ({
	page,
	baseURL
}) => {
	// A path with dot segments that resolve to //evil.example is not trusted.
	await page.goto('/account/login?next=' + encodeURIComponent('/..//evil.example'));
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(`${baseURL}/`);
	await signOut(page);

	// Encoded slashes: the value is `/%2F%2Fevil.com`.
	await page.goto('/account/login?next=/%252F%252Fevil.com');
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).not.toHaveURL(/account\/login/);
	expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
	await page.goto('/');
	await signOut(page);

	// A mistyped page: the player leaves Sign in and stays on this site.
	await page.goto('/account/login?next=/recrod');
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).not.toHaveURL(/account\/login/);
	expect(new URL(page.url()).origin).toBe(new URL(baseURL!).origin);
});

test('a signed-in player on the sign-in or sign-up page is sent home', async ({
	page,
	baseURL
}) => {
	await page.goto('/account/login');
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(`${baseURL}/`);
	await page.goto('/account/signup');
	await expect(page).toHaveURL(`${baseURL}/`);
});

test('an old confirmation link says it does not work and points to sign in', async ({ page }) => {
	await page.goto('/account/verify-email/not-a-real-key');
	await expect(
		page.getByRole('heading', { level: 1, name: "This link doesn't work anymore" })
	).toBeVisible();
	await expect(page.getByRole('link', { name: 'Sign in' })).toBeVisible();
});

test('reset a password from the emailed link, then sign in with the new one', async ({ page }) => {
	await page.goto('/account/login');
	await page.getByRole('link', { name: 'Forgot your password?' }).click();
	await expect(page).toHaveURL(/\/account\/password\/reset$/);
	await page.getByLabel('Email').fill(VERIFIED_EMAIL);
	await page.getByRole('button', { name: 'Send reset link' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();

	const key = await keyFor(page, 'reset_password', VERIFIED_EMAIL);
	await page.goto(`/account/password/reset/key/${key}`);
	await page.getByLabel('New password', { exact: true }).fill('a-brand-new-pass-77');
	await page.getByRole('button', { name: 'Save new password' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Password changed' })).toBeVisible();
	// A reset does not sign anyone in.
	await page.getByRole('link', { name: 'Sign in' }).click();
	await submitSignIn(page, VERIFIED_EMAIL, 'a-brand-new-pass-77');
	await expect(page).toHaveURL(/\/$/);
});

const ENDED = /You were signed out|Your session ended/;

async function resetWithSeededKey(page: Page) {
	await page.goto(`/account/password/reset/key/${MOCK_KEYS.resetPassword}`);
	await page.getByLabel('New password', { exact: true }).fill('a-brand-new-pass-77');
	await page.getByRole('button', { name: 'Save new password' }).click();
	await expect(page.getByRole('heading', { level: 1, name: 'Password changed' })).toBeVisible();
}

test('a reset for the account signed in here ends at a plain sign-in page', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await resetWithSeededKey(page);
	await expect(page.getByText("You're signed out on every device")).toBeVisible();
	await expect(page.getByRole('button', { name: 'Sign out' })).toHaveCount(0);

	await page.getByRole('link', { name: 'Sign in' }).click();
	await expect(page).toHaveURL(/\/account\/login$/);
	await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible();
	await expect(page.getByText(ENDED)).toHaveCount(0);
	await submitSignIn(page, VERIFIED_EMAIL, 'a-brand-new-pass-77');
	await expect(page).toHaveURL(/\/$/);
});

test('a reset while another account is signed in says so, and offers Sign out', async ({
	page
}) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await resetWithSeededKey(page);
	await expect(page.getByText('Another account is signed in on this device.')).toBeVisible();
	await expect(page.getByText("You're signed out on every device")).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
	await expectNoViolations(page);

	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page).toHaveURL(/\/account\/login$/);
	await expect(page.getByText(ENDED)).toHaveCount(0);
	await submitSignIn(page, VERIFIED_EMAIL, 'a-brand-new-pass-77');
	await expect(page).toHaveURL(/\/$/);

	// The link is used up.
	await page.goto(`/account/password/reset/key/${MOCK_KEYS.resetPassword}`);
	await expect(
		page.getByRole('heading', { level: 1, name: "This link doesn't work anymore" })
	).toBeVisible();
});

test('a reset link that no longer works offers a new one', async ({ page }) => {
	await page.goto('/account/password/reset/key/not-a-real-key');
	await expect(
		page.getByRole('heading', { level: 1, name: "This link doesn't work anymore" })
	).toBeVisible();
	await page.getByRole('link', { name: 'Send a new link' }).click();
	await expect(page).toHaveURL(/\/account\/password\/reset$/);
});

test('the seeded reset key from the mocks works for a deep link', async ({ page }) => {
	await page.goto(`/account/password/reset/key/${MOCK_KEYS.resetPassword}`);
	await expect(page.getByLabel('New password', { exact: true })).toBeVisible();
});

// Axe on the states the route list can't reach by URL. Zero violations, in both themes.
async function expectNoViolations(page: Page) {
	// The app renders after load, so wait for the page's title before axe reads the document.
	await expect(page).toHaveTitle(/OPEN Pickleball$/);
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	expect(results.violations).toEqual([]);
}

for (const scheme of ['dark', 'light'] as const) {
	test(`the paused sign-in alert has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await lockOut(page);
		await tryPassword(page, 'not-the-password');
		await expect(page.getByRole('alert')).toContainText(PAUSED);
		await expectNoViolations(page);
	});

	test(`the auth states have no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });

		// Sign in: field errors, then the wrong password banner.
		await page.goto('/account/login');
		await page.getByRole('button', { name: 'Sign in', exact: true }).click();
		await expect(page.getByLabel('Email')).toHaveAttribute('aria-invalid', 'true');
		await expectNoViolations(page);
		await submitSignIn(page, VERIFIED_EMAIL, 'not-the-password');
		await expect(page.getByRole('alert')).toBeVisible();
		await expectNoViolations(page);

		// Sign up with a weak password, then check your email.
		await page.goto('/account/signup');
		await expectNoViolations(page);
		// The backend refuses the weak password at Continue, on screen 1.
		await page.getByLabel('Email').fill('new.player@example.com');
		await page.getByLabel('Password', { exact: true }).fill('password');
		await page.getByLabel('Confirm password').fill('password');
		await page.getByRole('button', { name: 'Continue' }).click();
		await expect(page.getByLabel('Password', { exact: true })).toHaveAttribute(
			'aria-invalid',
			'true'
		);
		await expectNoViolations(page);
		await fillSignupAccount(page, 'new.player@example.com', 'a-long-enough-pass');
		// Screen 2 after the age check. Not before: axe reads the radios and Create account as low
		// contrast while the fieldset locks them (WCAG exempts inactive controls, axe does not see it).
		await submitAgeCheck(page);
		await expect(page.getByRole('button', { name: 'Change' })).toBeVisible();
		await expectNoViolations(page);
		await fillSignupDetails(page);
		await page.getByRole('button', { name: 'Create account' }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
		await expectNoViolations(page);

		// Email verified, and a link that no longer works.
		const key = await keyFor(page, 'verify_email', 'new.player@example.com');
		await page.goto(`/account/verify-email/${key}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Email verified' })).toBeVisible();
		await expectNoViolations(page);
		await page.goto('/account/verify-email/not-a-real-key');
		await expect(page.getByRole('heading', { level: 1, name: /doesn't work/ })).toBeVisible();
		await expectNoViolations(page);

		// Password reset: sent, and changed.
		await page.goto('/account/password/reset');
		await page.getByLabel('Email').fill(VERIFIED_EMAIL);
		await page.getByRole('button', { name: 'Send reset link' }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Check your email' })).toBeVisible();
		await expectNoViolations(page);
		await page.goto(`/account/password/reset/key/${MOCK_KEYS.resetPassword}`);
		await page.getByLabel('New password', { exact: true }).fill('a-brand-new-pass-77');
		await page.getByRole('button', { name: 'Save new password' }).click();
		await expect(page.getByRole('heading', { level: 1, name: 'Password changed' })).toBeVisible();
		await expectNoViolations(page);
	});
}
