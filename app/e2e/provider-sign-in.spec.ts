import type { Page } from '@playwright/test';
import {
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	TWO_FACTOR_EMAIL,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import {
	DUMMY_ANSWER,
	GOOGLE,
	answerProvider,
	expectNoSidewaysScroll,
	fillSignupDetails,
	signIn,
	submitAgeCheck,
	tabTo,
	turnOnProvider
} from './helpers';

// Sign-in with a provider (frontend#765), against PUBLIC_API_MOCK=all. The mocks can't answer the
// form, because it is a page load, so Playwright stands in for the backend and the provider. The
// provider is allauth's `dummy`, which only dev, tests and mock builds know. Made-up players only.

const INVITE = '/organizer/invites/made-up-key';
const AUTHORIZE = '/oauth/authorize/?response_type=code&client_id=made-up&state=abc';
const CALLBACK = '/account/provider/callback';

const continueWith = (page: Page) => page.getByRole('button', { name: 'Continue with Dummy' });
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

type Sent = { fields: Record<string, string>; referer: string | undefined };

/** Answer the form as the backend does once the provider is done: back to `callback_url`. */
async function standIn(page: Page, extra = ''): Promise<Sent[]> {
	const sent: Sent[] = [];
	await page.context().route('**/_allauth/browser/v1/auth/provider/redirect', async (route) => {
		const request = route.request();
		expect(request.method()).toBe('POST');
		const fields = Object.fromEntries(new URLSearchParams(request.postData() ?? ''));
		sent.push({ fields, referer: (await request.allHeaders()).referer });
		const back =
			fields.callback_url + (extra && (fields.callback_url.includes('?') ? '&' : '?')) + extra;
		await route.fulfill({
			contentType: 'text/html',
			body: `<title>Provider</title><script>location.replace(${JSON.stringify(back)})</script>`
		});
	});
	return sent;
}

/** Every address in this tab's history, as the browser has it. */
const entries = (page: Page) =>
	page.evaluate(() =>
		(window as unknown as { navigation: { entries(): { url: string | null }[] } }).navigation
			.entries()
			.map((entry) => entry.url ?? '')
	);

test('with no provider on, nothing new shows and nothing new is asked', async ({ page }) => {
	const asked: string[] = [];
	page.on('request', (request) => {
		if (request.url().includes('provider')) asked.push(request.url());
	});
	for (const path of ['/account/login', '/account/signup']) {
		await page.goto(path);
		await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
		await page.waitForLoadState('networkidle');
		await expect(page.getByRole('button', { name: /Continue with/ })).toHaveCount(0);
	}
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/profile/security');
	await expect(page.getByRole('button', { name: 'Change password' })).toBeVisible();
	await page.waitForLoadState('networkidle');
	await expect(page.getByRole('heading', { name: 'Sign-in accounts' })).toHaveCount(0);
	expect(asked.filter((url) => url.includes('/_allauth/'))).toEqual([]);
});

test('a new player signs up with a provider, and goes on to next', async ({ page }) => {
	await turnOnProvider(page);
	const sent = await standIn(page);
	await page.goto('/account/login?next=%2Fplayers');
	await answerProvider(page);
	await continueWith(page).click();
	await expect(h1(page, 'Finish creating your account')).toBeVisible();
	expect(sent).toHaveLength(1);
	expect(sent[0].fields).toEqual({
		provider: 'dummy',
		process: 'login',
		callback_url: `${CALLBACK}?next=%2Fplayers`,
		csrfmiddlewaretoken: expect.stringMatching(/.+/)
	});
	await expect(page.getByLabel('Email', { exact: true })).toHaveValue(DUMMY_ANSWER.email);
	await submitAgeCheck(page);
	await fillSignupDetails(page);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page).toHaveURL(/\/players$/);
	expect((await entries(page)).filter((url) => url.includes(CALLBACK))).toEqual([]);
});

test('Google shows with its logo wherever a player can sign in with it', async ({ page }) => {
	await turnOnProvider(page, GOOGLE);
	const google = page.getByRole('button', { name: 'Continue with Google' });
	for (const path of ['/account/signup', '/account/login']) {
		await page.goto(path);
		await expect(google).toBeVisible();
		// Loaded, so the policy let it.
		await expect
			.poll(() => google.locator('img').evaluate((logo: HTMLImageElement) => logo.naturalWidth))
			.toBe(80);
	}
	const sent = await standIn(page, 'error=rate_limited');
	await google.click();
	await expect(h1(page, 'Too many sign-ins right now.')).toBeFocused();
	expect(sent).toHaveLength(1);
	expect(sent[0].fields).toMatchObject({ provider: 'google', process: 'login' });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/profile/security');
	await expect(page.getByRole('button', { name: 'Connect Google' })).toBeVisible();
});

test('a return sent twice: Go to sign in finds the player signed in by then', async ({ page }) => {
	await turnOnProvider(page);
	await page.evaluate(
		([email, uid]) =>
			window.__openMock!.edit((state) => {
				state.accounts.find((account) => account.email === email)!.providers = [
					{ provider: 'dummy', uid, connectedAt: 0 }
				];
			}),
		[VERIFIED_EMAIL, DUMMY_ANSWER.uid]
	);
	// As the backend sends it: with no `next`, so the page the player was going to is lost.
	const back = `${CALLBACK}?error=unknown`;
	const toLogin = page.getByRole('link', { name: 'Go to sign in' });
	// Nobody signed in: Sign in opens.
	await page.goto(back);
	await toLogin.click();
	await expect(page).toHaveURL(/\/account\/login$/);
	// The first return signs the player in while this page already shows.
	await page.goto(back);
	await expect(h1(page, "We couldn't finish the sign-in.")).toBeFocused();
	expect(await answerProvider(page)).toBeNull();
	await toLogin.click();
	await expect(page).toHaveURL((url) => url.pathname === '/');
	expect((await entries(page)).filter((url) => url.includes(CALLBACK))).toEqual([]);
	// The same address again, now signed in.
	await page.goto(back);
	await expect(h1(page, "You're signed in to OPEN.")).toBeFocused();
});

for (const next of ['', '&next=%2Fplayers']) {
	test(`a return sent twice: Go to sign in shows the sign-up that waits${next && ', with next'}`, async ({
		page
	}) => {
		await turnOnProvider(page);
		await page.goto(`${CALLBACK}?error=unknown${next}`);
		await expect(h1(page, "We couldn't finish the sign-in.")).toBeFocused();
		await answerProvider(page);
		await page.getByRole('link', { name: 'Go to sign in' }).click();
		await expect(h1(page, 'Finish creating your account')).toBeVisible();
		await expect(page).toHaveURL(new RegExp(`${CALLBACK}${next && '\\?next=%2Fplayers'}$`));
		expect((await entries(page)).filter((url) => url.includes('error='))).toEqual([]);
		await submitAgeCheck(page);
		await fillSignupDetails(page);
		await page.getByRole('button', { name: 'Create account' }).click();
		await expect(page).toHaveURL((url) => url.pathname === (next ? '/players' : '/'));
		expect((await entries(page)).filter((url) => url.includes(CALLBACK))).toEqual([]);
	});
}

test('an address the provider did not verify gets a link', async ({ page }) => {
	await turnOnProvider(page);
	await answerProvider(page, { verified: false });
	await page.goto(CALLBACK);
	await expect(page.getByText("We'll send you a link to verify this email.")).toBeVisible();
	await submitAgeCheck(page);
	await fillSignupDetails(page);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(h1(page, 'Check your email')).toBeVisible();
	await expect(page.getByText(DUMMY_ANSWER.email)).toBeVisible();
	// The same after a reload: the backend still waits for the link.
	await page.reload();
	await expect(h1(page, 'Check your email')).toBeVisible();
});

test('under 13 gets the refusal email sign-up gives', async ({ page }) => {
	await turnOnProvider(page);
	await answerProvider(page);
	await page.goto(CALLBACK);
	await submitAgeCheck(page, String(new Date().getFullYear() - 8));
	await expect(page.getByText("We can't create an account with these details.")).toBeVisible();
	await expect(page.getByRole('button', { name: 'Create account' })).toBeDisabled();
});

test('a reload after the refusal does not say to start again', async ({ page }) => {
	await turnOnProvider(page);
	await answerProvider(page);
	await page.goto(`${CALLBACK}?next=%2Fplayers`);
	await submitAgeCheck(page, String(new Date().getFullYear() - 8));
	await expect(page.getByText("We can't create an account with these details.")).toBeVisible();
	await page.reload();
	await expect(h1(page, "There's no sign-in to finish here.")).toBeFocused();
	await expect(page.getByText("It may have ended, or it's already done.")).toBeVisible();
	await expect(page.getByText(/start again/i)).toHaveCount(0);
	await page.getByRole('link', { name: 'Go to sign in' }).click();
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fplayers$/);
});

test('an account with two-factor gets the code step, then next', async ({ page }) => {
	await turnOnProvider(page);
	await standIn(page);
	await page.goto('/account/login?next=%2Fplayers');
	await expect(continueWith(page)).toBeVisible();
	await page.evaluate(
		([email, uid]) =>
			window.__openMock!.edit((state) => {
				state.accounts.find((account) => account.email === email)!.providers = [
					{ provider: 'dummy', uid, connectedAt: 0 }
				];
			}),
		[TWO_FACTOR_EMAIL, DUMMY_ANSWER.uid]
	);
	await answerProvider(page);
	await continueWith(page).click();
	await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Continue', exact: true }).click();
	await expect(page).toHaveURL(/\/players$/);
});

test('a cancelled sign-in says so, and leads back to Sign in with next', async ({ page }) => {
	await turnOnProvider(page);
	await standIn(page, 'error=cancelled&error_process=login');
	await page.goto('/account/login?next=%2Fplayers');
	await continueWith(page).click();
	await expect(h1(page, 'You stopped the sign-in.')).toBeFocused();
	await page.getByRole('link', { name: 'Go to sign in' }).click();
	await expect(page).toHaveURL(/\/account\/login\?next=%2Fplayers$/);
	expect((await entries(page)).filter((url) => url.includes(CALLBACK))).toEqual([]);
});

for (const [name, next, secret] of [
	['an invite', INVITE, 'made-up-key'],
	['the authorize address', AUTHORIZE, 'authorize']
] as const) {
	test(`${name} is in no history entry and no Referer`, async ({ page }) => {
		await turnOnProvider(page);
		const sent = await standIn(page, 'error=cancelled&error_process=login');
		await page.goto(`/account/login?next=${encodeURIComponent(next)}`);
		await continueWith(page).click();
		await expect(h1(page, 'You stopped the sign-in.')).toBeVisible();
		// Only the app's own origin, or nothing. It is in the form, which only the backend reads.
		expect(sent[0].referer ?? '').not.toMatch(/next|account/);
		expect(sent[0].fields.callback_url).toContain(encodeURIComponent(next));
		const others = (await entries(page)).slice(0, -1);
		expect(others.filter((url) => url.includes(secret))).toEqual([]);
	});
}

test('the button works again after the back button', async ({ page }) => {
	await turnOnProvider(page);
	await page.goto('/account/login');
	await page
		.context()
		.route('**/auth/provider/redirect', (route) =>
			route.fulfill({ contentType: 'text/html', body: '<title>P</title><h1>Provider page</h1>' })
		);
	await continueWith(page).click();
	await expect(h1(page, 'Provider page')).toBeVisible();
	await page.goBack();
	await expect(continueWith(page)).toHaveAttribute('aria-disabled', 'false');
});

test('a player connects an account, then disconnects it', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await turnOnProvider(page);
	const sent: Record<string, string>[] = [];
	// The page it opens stays, so the mocks can take the answer after the player confirmed.
	await page.context().route('**/_allauth/browser/v1/auth/provider/redirect', async (route) => {
		sent.push(Object.fromEntries(new URLSearchParams(route.request().postData() ?? '')));
		await route.fulfill({
			contentType: 'text/html',
			body: '<title>Provider</title><h1>Provider page</h1>'
		});
	});
	await page.goto('/profile/security');
	const connect = page.getByRole('button', { name: 'Connect Dummy' });
	await connect.click();
	const prompt = page.getByRole('dialog');
	await prompt.getByLabel('Password', { exact: true }).fill(MOCK_PASSWORD);
	await prompt.getByRole('button', { name: 'Confirm', exact: true }).click();
	await expect(h1(page, 'Provider page')).toBeVisible();
	expect(sent).toHaveLength(1);
	expect(sent[0]).toMatchObject({
		process: 'connect',
		callback_url: `${CALLBACK}?next=%2Fprofile%2Fsecurity`
	});
	await page.goto('/profile/security');
	expect(await answerProvider(page, {}, 'connect')).toBeNull();
	await page.goto(`${CALLBACK}?next=%2Fprofile%2Fsecurity`);
	await expect(page).toHaveURL(/\/profile\/security$/);
	await page.getByRole('button', { name: 'Disconnect Dummy' }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Disconnect' }).click();
	await expect(page.getByText('Dummy is disconnected.')).toBeVisible();
	await expect(connect).toBeVisible();
});

test('a player with no password is offered a link, and keeps their only way in', async ({
	page
}) => {
	await turnOnProvider(page);
	await answerProvider(page);
	await page.goto(CALLBACK);
	await submitAgeCheck(page);
	await fillSignupDetails(page);
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page).toHaveURL(/\/$/);
	await page.goto('/profile/security');
	await expect(page.getByRole('heading', { name: 'Set a password' })).toBeVisible();
	await expect(page.getByLabel('Current password')).toHaveCount(0);
	await expect(page.getByText(/You can't disconnect it/)).toBeVisible();
	await page.getByRole('button', { name: 'Email me a link' }).click();
	await expect(page.getByText(`We sent a link to ${DUMMY_ANSWER.email}.`)).toBeVisible();
	const kinds = await page.evaluate(() => {
		let last = '';
		window.__openMock!.edit((state) => {
			last = state.outbox.at(-1)?.kind ?? '';
		});
		return last;
	});
	expect(kinds).toContain('reset');
});

test('the button is reached and pressed with the keyboard, and fits 320px', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 700 });
	await turnOnProvider(page);
	const sent = await standIn(page, 'error=denied&error_process=login');
	await page.goto('/account/login');
	await expect(continueWith(page)).toBeVisible();
	await expectNoSidewaysScroll(page);
	await tabTo(page, continueWith(page));
	await page.keyboard.press('Enter');
	await expect(h1(page, "The sign-in wasn't allowed.")).toBeVisible();
	expect(sent).toHaveLength(1);
	await expectNoSidewaysScroll(page);
});
