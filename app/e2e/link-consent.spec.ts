import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import {
	AGREEMENTS_PRIVACY_EMAIL,
	LINK_HANDLES,
	MFA_REQUIRED_EMAIL,
	MOCK_PASSWORD,
	MOCK_TOTP_CODE,
	NO_BIRTH_DATE_PLAYER,
	ORGANIZER_EMAIL,
	TWO_FACTOR_EMAIL,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { fillSignup, signIn, submitSignIn } from './helpers';

// Log in with OPEN (frontend#520), against PUBLIC_API_MOCK=all. The mock has no authorize step and
// no platform, so Playwright stands in for both. Made-up players and platforms only.

const AUTHORIZE =
	'/oauth/authorize/?response_type=code&client_id=made-up&state=abc%2B%2F%3D&scope=profile%3Aread';
const LOGIN = `/account/login?next=${encodeURIComponent(AUTHORIZE)}`;
const consent = (handle: string) => `/link/consent?request=${handle}`;

const allow = (page: Page) => page.getByRole('button', { name: 'Allow', exact: true });
const refuse = (page: Page) => page.getByRole('button', { name: "Don't allow" });
const heading = (page: Page, name: string) =>
	page.getByRole('heading', { level: 1, name, exact: true });

/** The backend's authorize step and the platforms. Gives the authorize addresses it was asked for. */
async function standIns(page: Page, handle: string = LINK_HANDLES.platform) {
	const asked: string[] = [];
	// On the context: the mock's service worker controls the page, so `page.route` misses these.
	await page.context().route('**/oauth/authorize/**', async (route) => {
		const url = new URL(route.request().url());
		asked.push(url.pathname + url.search);
		await route.fulfill({
			contentType: 'text/html',
			body: `<title>Authorize</title><script>location.replace(${JSON.stringify(consent(handle))})</script>`
		});
	});
	await page
		.context()
		.route(/^https:\/\/[a-z-]+\.example\//, (route) =>
			route.fulfill({ contentType: 'text/html', body: '<title>Platform</title><h1>Platform</h1>' })
		);
	return asked;
}

async function scan(page: Page) {
	await page.evaluate(() =>
		Promise.all(
			document
				.getAnimations()
				.filter((a) => a.effect?.getTiming().iterations !== Infinity)
				.map((a) => a.finished.catch(() => undefined))
		)
	);
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	expect(results.violations).toEqual([]);
}

test('a signed-out player signs in, allows the link and lands on the platform', async ({
	page
}) => {
	const asked = await standIns(page);
	await page.goto(LOGIN);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);

	await expect(heading(page, 'Link your account')).toBeVisible();
	expect(asked).toEqual([AUTHORIZE]);
	await expect(page.getByText('Paddle Planner wants to link to your OPEN account.')).toBeVisible();
	await expect(page.getByText("It's a partner platform. OPEN doesn't run it.")).toBeVisible();
	await expect(page.getByRole('main').getByText('Tamsin Vale')).toBeVisible();
	await expect(page.getByRole('navigation')).toHaveCount(0);
	await scan(page);

	await allow(page).click();
	await expect(heading(page, 'Platform')).toBeVisible();
	const to = new URL(page.url());
	expect(to.origin).toBe('https://planner.example');
	expect(to.searchParams.has('code')).toBe(true);
	// The consent page is out of the history, so Back never returns to a used request.
	await page.goBack();
	expect(page.url()).not.toContain('/link/');
});

test('two-factor keeps the way to the link', async ({ page }) => {
	const asked = await standIns(page);
	await page.goto(LOGIN);
	await submitSignIn(page, TWO_FACTOR_EMAIL, MOCK_PASSWORD);
	await page.getByLabel('Code from your app').fill(MOCK_TOTP_CODE);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(heading(page, 'Link your account')).toBeVisible();
	expect(asked).toEqual([AUTHORIZE]);
});

test('a new player signs up on the way and can go on to sign in', async ({ page }) => {
	await standIns(page);
	await page.goto(LOGIN);
	await page.getByRole('link', { name: 'Create account' }).click();
	await expect(page).toHaveURL(`/account/signup?next=${encodeURIComponent(AUTHORIZE)}`);
	await fillSignup(page, 'new.linker@example.com', 'a-long-made-up-password');
	await page.getByRole('button', { name: 'Create account' }).click();
	await expect(page.getByRole('link', { name: 'Go to sign in' })).toHaveAttribute(
		'href',
		`/account/login?next=${encodeURIComponent(AUTHORIZE)}`
	);
});

test("don't allow goes back to the platform with no code", async ({ page }) => {
	await standIns(page);
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(consent(LINK_HANDLES.organizer));
	await expect(page.getByText('It is run by Larkspur Paddle League (G-K7MQ-2RD4).')).toBeVisible();
	await refuse(page).click();
	await expect(heading(page, 'Platform')).toBeVisible();
	const to = new URL(page.url());
	expect(to.searchParams.get('error')).toBe('access_denied');
	expect(to.searchParams.has('code')).toBe(false);
});

test('an ended, an unknown and a missing request say to start again', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	for (const path of [consent(LINK_HANDLES.ended), consent('nothing'), '/link/consent']) {
		await page.goto(path);
		await expect(page.getByText('This request has ended.')).toBeVisible();
		await expect(page.getByText('Go back to the app you came from and start again.')).toBeVisible();
		await expect(page.getByRole('main').getByRole('button')).toHaveCount(0);
	}
	await scan(page);
});

test('an account that may not link can only turn it down', async ({ page }) => {
	await standIns(page);
	await signIn(page, NO_BIRTH_DATE_PLAYER.accountEmail, MOCK_PASSWORD);
	await page.goto(consent(LINK_HANDLES.platform));
	await allow(page).click();
	await expect(
		page.getByText('This OPEN player profile cannot be linked to a partner app.')
	).toBeVisible();
	await expect(allow(page)).toHaveCount(0);
	await expect(page.getByRole('link', { name: 'Create your profile' })).toHaveCount(0);
	await scan(page);
	await refuse(page).click();
	await expect(heading(page, 'Platform')).toBeVisible();
});

test('an account with no player gets a link to create one', async ({ page }) => {
	await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
	await page.goto(consent(LINK_HANDLES.platform));
	await expect(page.getByRole('main').getByText(ORGANIZER_EMAIL)).toBeVisible();
	await allow(page).click();
	await page.getByRole('link', { name: 'Create your profile' }).click();
	await expect(page).toHaveURL(/\/$/);
});

test('Not you? Sign out leaves the request behind and answers nothing', async ({ page }) => {
	const calls: string[] = [];
	page.on('request', (request) => {
		if (request.url().includes('link-requests') && request.method() === 'POST') {
			calls.push(request.url());
		}
	});
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(consent(LINK_HANDLES.platform));
	await expect(page.getByText('Not you?')).toBeVisible();
	await page.getByRole('button', { name: 'Sign out' }).click();
	await expect(page.getByText("You're signed out.")).toBeVisible();
	await expect(page.getByText('Go back to the app you came from and start again.')).toBeVisible();
	await expect(page).toHaveURL('/link/consent');
	await expect(page.getByText('Paddle Planner')).toHaveCount(0);
	await scan(page);
	await page.goBack();
	expect(page.url()).not.toContain('request=');
	expect(calls).toEqual([]);
});

test('a signed-in player with terms to accept goes on only by pressing Continue', async ({
	page
}) => {
	const asked = await standIns(page);
	await signIn(page, AGREEMENTS_PRIVACY_EMAIL, MOCK_PASSWORD);
	await page.goto(LOGIN);
	await expect(heading(page, 'Continue linking your account')).toBeVisible();
	await expect(page.getByRole('navigation')).toHaveCount(0);
	const notice = page.getByTestId('agreements-notice');
	await notice.getByRole('checkbox', { name: /Privacy Policy/ }).check();
	await notice.getByRole('button', { name: 'Accept' }).click();
	await expect(notice).toBeHidden();
	await scan(page);
	expect(asked).toEqual([]);
	await page.getByRole('button', { name: 'Continue' }).click();
	await expect(allow(page)).toBeVisible();
	expect(asked).toEqual([AUTHORIZE]);
});

test('an account that must have two-factor is sent to set it up', async ({ page }) => {
	await signIn(page, MFA_REQUIRED_EMAIL, MOCK_PASSWORD);
	await page.goto(LOGIN);
	await expect(page.getByText('Your account needs two-factor authentication.')).toBeVisible();
	await expect(page.getByRole('main').getByRole('button', { name: 'Continue' })).toHaveCount(0);
	await page.getByRole('main').getByRole('link', { name: 'Set up two-factor' }).click();
	await expect(page).toHaveURL(/\/profile\/two-factor$/);
});

test('long names fit a 320px phone, and the request is not stored or logged', async ({ page }) => {
	const logged: string[] = [];
	page.on('console', (message) => {
		// The mock API logs each call it answers. It is never in the real build (`check:build`).
		if (!message.text().startsWith('[MSW]')) logged.push(message.text());
	});
	await page.setViewportSize({ width: 320, height: 640 });
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto(consent(LINK_HANDLES.longNames));
	await expect(allow(page)).toBeVisible();
	expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(320);
	await scan(page);

	const stored = await page.evaluate(async () => {
		const kept = [document.cookie];
		for (const store of [localStorage, sessionStorage]) {
			for (const key of Object.keys(store)) {
				// The mock backend keeps its own state here, with every fixture. Not the app's.
				if (!key.startsWith('open-mock-state')) kept.push(key, store.getItem(key) ?? '');
			}
		}
		for (const name of await caches.keys()) {
			for (const request of await (await caches.open(name)).keys()) kept.push(request.url);
		}
		return kept.join('\n');
	});
	expect(stored).not.toContain(LINK_HANDLES.longNames);
	expect(logged.join('\n')).not.toContain(LINK_HANDLES.longNames);
});
