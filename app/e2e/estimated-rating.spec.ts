import type { Page } from '@playwright/test';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL, WAITING_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import {
	answerProvider,
	fillSignup,
	fillSignupDetails,
	giveEstimate,
	signIn,
	submitAgeCheck,
	submitSignIn,
	tabTo,
	turnOnProvider
} from './helpers';

// A player's own estimated rating (frontend#982): asked for at sign-up, shown only to them on
// Profile details, and removed there for good. Every name here is made up.

const PASSWORD = 'a-long-enough-pass';
const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;

const box = (page: Page) => page.getByLabel('What is your estimated rating? (optional)');
const create = (page: Page) => page.getByRole('button', { name: 'Create account' });
const row = (page: Page) => page.getByTestId('profile-estimate');
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name });

type Sent = { call: string; body: string };

/**
 * The raw body of each write, as the app hands it to fetch. The mock service worker answers in the
 * page, so Playwright sees no body.
 */
async function recordBodies(page: Page): Promise<Sent[]> {
	const sent: Sent[] = [];
	await page.exposeFunction('recordBody', (one: Sent) => void sent.push(one));
	await page.addInitScript(() => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const request = new Request(input, init);
			if (request.method !== 'GET') {
				const { pathname } = new URL(request.url);
				await (window as unknown as { recordBody: (one: Sent) => Promise<void> }).recordBody({
					call: `${request.method} ${pathname}`,
					body: await request.clone().text()
				});
			}
			return real(request);
		};
	});
	return sent;
}

const bodiesOf = (sent: Sent[], call: string) =>
	sent.filter((one) => one.call === call).map((one) => one.body);

const SIGNUP = 'POST /_allauth/browser/v1/auth/signup';
const PROVIDER_SIGNUP = 'POST /_allauth/browser/v1/auth/provider/signup';

/** Open the link of the verification email the mocks keep. */
async function verify(page: Page, email: string) {
	const key = await page.evaluate(
		(to) =>
			(
				window as unknown as {
					__openMock: { mail: () => { kind: string; to: string; key: string | null }[] };
				}
			).__openMock
				.mail()
				.filter((mail) => mail.kind === 'verify_email' && mail.to === to)
				.at(-1)?.key,
		email
	);
	await page.goto(`/account/verify-email/${key}`);
	await expect(h1(page, 'Email verified')).toBeVisible();
}

test('a player gives one at sign-up, sees it, and removes it for good', async ({ page }) => {
	const email = 'estimate.given@example.com';
	const sent = await recordBodies(page);
	await page.goto('/account/signup');
	await fillSignup(page, email, PASSWORD);
	await box(page).fill(' 3.50 ');
	await create(page).click();
	await expect(h1(page, 'Check your email')).toBeVisible();
	const [body, ...more] = bodiesOf(sent, SIGNUP);
	expect(more).toEqual([]);
	// Text, so the zero stays.
	expect(body).toContain('"estimated_rating":"3.50"');

	await verify(page, email);
	await signIn(page, email, PASSWORD);
	await page.goto('/profile/details');
	await expect(row(page)).toContainText('3.50');
	await expect(row(page)).toContainText(
		'Your own guess from when you joined, not a rating. Only you can see it.'
	);
	await row(page).getByRole('button', { name: 'Remove your estimated rating' }).click();
	const dialog = page.getByRole('alertdialog', { name: 'Remove your estimated rating?' });
	await dialog.getByRole('button', { name: 'Remove' }).click();
	await expect(page.getByText('Estimated rating removed')).toBeVisible();
	await expect(row(page)).toHaveCount(0);
	await expect(h1(page, 'Profile details')).toBeFocused();
	expect(bodiesOf(sent, 'PATCH /api/v1/me/player')).toEqual(['{"estimated_rating":null}']);

	await page.reload();
	await expect(page.getByTestId('profile-name')).toBeVisible();
	await expect(row(page)).toHaveCount(0);
});

test('a sign-up without one sends no key for it', async ({ page }) => {
	const sent = await recordBodies(page);
	await page.goto('/account/signup');
	await fillSignup(page, 'estimate.none@example.com', PASSWORD);
	await create(page).click();
	await expect(h1(page, 'Check your email')).toBeVisible();
	const bodies = bodiesOf(sent, SIGNUP);
	expect(bodies).toHaveLength(1);
	expect(bodies[0]).not.toContain('estimated_rating');
});

test('a sign-up with a provider sends it too', async ({ page }) => {
	const sent = await recordBodies(page);
	await turnOnProvider(page);
	await answerProvider(page);
	await page.goto('/account/provider/callback');
	await submitAgeCheck(page);
	await fillSignupDetails(page);
	await box(page).fill('4');
	await create(page).click();
	await expect(page).toHaveURL(/\/$/);
	expect(bodiesOf(sent, PROVIDER_SIGNUP)).toEqual([
		expect.stringContaining('"estimated_rating":"4"')
	]);
	await page.goto('/profile/details');
	await expect(row(page)).toContainText('4.00');
});

test('with the keyboard only, a wrong value keeps focus on the box and sends nothing', async ({
	page
}) => {
	const sent = await recordBodies(page);
	await page.goto('/account/signup');
	await fillSignup(page, 'estimate.keys@example.com', PASSWORD);
	await page.getByLabel('Last name').focus();
	await tabTo(page, box(page));
	for (const [typed, message] of [
		['3,5', 'Use a point for decimals, not a comma.'],
		['1.99', 'Enter a number from 2.00 to 8.00.'],
		['3.255', 'Enter at most two decimal places.']
	]) {
		await page.keyboard.press('ControlOrMeta+a');
		await page.keyboard.type(typed);
		await page.keyboard.press('Enter');
		await expect(box(page)).toHaveAccessibleDescription(message);
		await expect(box(page)).toBeFocused();
	}
	await expect(page.getByLabel('First name')).toHaveValue('Avery');
	expect(bodiesOf(sent, SIGNUP)).toEqual([]);
	await page.keyboard.press('ControlOrMeta+a');
	await page.keyboard.type('3.25');
	await page.keyboard.press('Enter');
	await expect(h1(page, 'Check your email')).toBeVisible();
	expect(bodiesOf(sent, SIGNUP)).toHaveLength(1);
});

test.describe('an account whose details wait', () => {
	test.beforeEach(async ({ page }) => {
		await page.goto('/account/login');
		await page.waitForFunction(() => window.__openMock !== undefined);
		await page.evaluate(
			(email) =>
				window.__openMock!.edit((state) => {
					state.accounts.find((a) => a.email === email)!.signupDetails!.estimatedRating = '3.50';
				}),
			WAITING_EMAIL
		);
		await page.goto('/account/login');
		await submitSignIn(page, WAITING_EMAIL, MOCK_PASSWORD);
		await expect(page.getByRole('heading', { name: 'Check your details' })).toBeVisible();
	});

	test('checks the estimate with the rest, and confirms it', async ({ page }) => {
		await expect(page.getByRole('term').last()).toHaveText('Your estimated rating');
		await expect(page.getByRole('definition').last()).toHaveText('3.50');
		await page.getByRole('button', { name: 'These are my details' }).click();
		await expect(page.getByTestId('my-code')).toHaveText(/^P-/);
		await page.goto('/profile/details');
		await expect(row(page)).toContainText('3.50');
	});

	test('can empty it with Change details, and then has none', async ({ page }) => {
		await page.getByRole('button', { name: 'Change details' }).click();
		await expect(box(page)).toHaveValue('3.50');
		await box(page).fill('');
		await page.getByRole('button', { name: 'Save and show my code' }).click();
		await expect(page.getByTestId('my-code')).toHaveText(/^P-/);
		await page.goto('/profile/details');
		await expect(page.getByTestId('profile-name')).toBeVisible();
		await expect(row(page)).toHaveCount(0);
	});
});

test('it shows on Profile details only: not on Home, in the preview or to another player', async ({
	page
}) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await giveEstimate(page, tamsin.code, '7.77');
	await giveEstimate(page, oren.code, '7.66');
	for (const path of ['/', `/players/${tamsin.code}`, `/players/${oren.code}`]) {
		await page.goto(path);
		await expect(page.getByTestId('ratings')).toBeVisible();
		await expect(page.getByText(/estimated rating|7\.77|7\.66/i)).toHaveCount(0);
	}
	await page.goto('/profile/details');
	await expect(row(page)).toContainText('7.77');
});
