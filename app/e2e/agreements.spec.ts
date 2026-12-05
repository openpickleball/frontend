import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	AGREEMENTS_BOTH_EMAIL,
	AGREEMENTS_PRIVACY_EMAIL,
	MOCK_PASSWORD,
	PLAYERS,
	VERIFIED_EMAIL,
	type AgreementName
} from '../src/lib/mocks/fixtures';
import { mainNav, openFromNav, signIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all. `agreements@example.com` accepted older versions of both the
// Terms of Service and the Privacy Policy, and `privacy@example.com` an older Privacy Policy
// only, so the mock answers 403 `agreements_required` until they accept (backend ADR 0082).
// `window.__openMock.moveAgreementVersion` publishes a new version mid-session. Every account here
// is made up, and each test has its own mock state.

const notice = (page: Page) => page.getByTestId('agreements-notice');

async function moveAgreementVersion(page: Page, agreement: AgreementName) {
	await page.waitForFunction(() => '__openMock' in window);
	await page.evaluate(
		(agreement) =>
			(
				window as unknown as {
					__openMock: { moveAgreementVersion: (agreement: AgreementName) => void };
				}
			).__openMock.moveAgreementVersion(agreement),
		agreement
	);
}

/** Press Tab until `target` has focus. */
async function tabTo(page: Page, target: Locator) {
	for (let i = 0; i < 30; i++) {
		if (await target.evaluate((el) => el === document.activeElement)) break;
		await page.keyboard.press('Tab');
	}
	await expect(target).toBeFocused();
}

test('a player held on load accepts both, then the page loads', async ({ page }) => {
	await signIn(page, AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD);
	const held = notice(page);
	await expect(
		held.getByRole('heading', { name: 'We updated our Terms of Service and Privacy Policy' })
	).toBeVisible();
	const terms = held.getByRole('link', { name: 'Terms of Service (opens in a new tab)' });
	await expect(terms).toHaveAttribute('href', 'https://openpb.org/terms/');
	await expect(terms).toHaveAttribute('target', '_blank');
	await expect(terms).toHaveAttribute('rel', 'noopener');
	const privacy = held.getByRole('link', { name: 'Privacy Policy (opens in a new tab)' });
	await expect(privacy).toHaveAttribute('href', 'https://openpb.org/privacy/');
	await expect(privacy).toHaveAttribute('target', '_blank');
	// The page underneath points to the notice and claims no other problem.
	await expect(
		page.getByText('Accept the updated terms at the top of the page, then try again.').first()
	).toBeVisible();
	await expect(page.getByText(/not verified|can't reach the server/)).toHaveCount(0);

	await held.getByRole('checkbox', { name: /Terms of Service/ }).check();
	await held.getByRole('checkbox', { name: /Privacy Policy/ }).check();
	await held.getByRole('button', { name: 'Accept' }).click();
	await expect(held).toBeHidden();
	// The code gate runs again: this made-up account has no player yet, so it asks for details.
	await expect(page.getByRole('heading', { name: 'Finish your player profile' })).toBeVisible();
});

test('a player with only a new Privacy Policy sees only that one', async ({ page }) => {
	await signIn(page, AGREEMENTS_PRIVACY_EMAIL, MOCK_PASSWORD);
	const held = notice(page);
	await expect(held.getByRole('heading', { name: 'We updated our Privacy Policy' })).toBeVisible();
	await expect(held.getByRole('checkbox')).toHaveCount(1);
	await expect(held.getByRole('link', { name: /Terms of Service/ })).toHaveCount(0);
	await held.getByRole('checkbox', { name: /Privacy Policy/ }).check();
	await held.getByRole('button', { name: 'Accept' }).click();
	await expect(held).toBeHidden();
});

test('Accept with a box unticked says so on that box and sends nothing', async ({ page }) => {
	await signIn(page, AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD);
	const held = notice(page);
	await held.getByRole('checkbox', { name: /Terms of Service/ }).check();
	let posted = false;
	page.on('request', (request) => {
		if (request.method() === 'POST' && request.url().endsWith('/api/v1/accounts/me/agreements')) {
			posted = true;
		}
	});
	await held.getByRole('button', { name: 'Accept' }).click();
	const box = held.getByRole('checkbox', { name: /Privacy Policy/ });
	await expect(box).toHaveAttribute('aria-invalid', 'true');
	await expect(held.getByText('Accept the Privacy Policy.')).toBeVisible();
	expect(posted).toBe(false);
	await expect(held).toBeVisible();
});

test('a version published mid-session holds the next call and takes focus', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(notice(page)).toHaveCount(0);
	await moveAgreementVersion(page, 'privacy_policy');
	await mainNav(page).getByRole('link', { name: 'Matches', exact: true }).click();
	const heading = notice(page).getByRole('heading', { name: 'We updated our Privacy Policy' });
	await expect(heading).toBeVisible();
	await expect(heading).toBeFocused();
	// Clear of the sticky top bar.
	const top = await heading.evaluate((el) => el.getBoundingClientRect().top);
	expect(top).toBeGreaterThanOrEqual(0);

	await notice(page)
		.getByRole('checkbox', { name: /Privacy Policy/ })
		.check();
	await notice(page).getByRole('button', { name: 'Accept' }).click();
	await expect(notice(page)).toBeHidden();
	await expect(page.getByText('Accept the updated terms at the top of the page')).toHaveCount(0);
	// The list the hold refused loads now, without a reload (review round 1, F6).
	await expect(page.locator('#main').getByTestId('match-row').first()).toBeVisible();
});

test('a page that loads its own data loads it after the accept', async ({ page }) => {
	// Review round 1, F6: the player profile loads in its component, which the route loads that
	// an accept reruns do not reach.
	const oren = PLAYERS.find((p) => p.key === 'oren')!;
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await moveAgreementVersion(page, 'privacy_policy');
	await page.goto(`/players/${oren.code}`);
	const held = notice(page);
	await expect(held).toBeVisible();
	await held.getByRole('checkbox', { name: /Privacy Policy/ }).check();
	await held.getByRole('button', { name: 'Accept' }).click();
	await expect(held).toBeHidden();
	await expect(page.getByRole('heading', { level: 1, name: 'Oren Quill' })).toBeVisible();
	await expect(page.getByText("This player didn't load.")).toHaveCount(0);
});

test('while held, the data export and the delete dialog still work from Settings', async ({
	page
}) => {
	await signIn(page, AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD);
	await expect(notice(page)).toBeVisible();
	await openFromNav(page, 'Settings');
	await expect(page.getByRole('heading', { level: 1, name: 'Settings' })).toBeVisible();

	await page.getByRole('button', { name: /Delete your account/ }).click();
	const dialog = page.getByRole('alertdialog', { name: 'Delete your account?' });
	await expect(dialog).toBeVisible();
	await dialog.getByRole('button', { name: 'Cancel' }).click();
	await expect(dialog).toBeHidden();

	await page.getByRole('link', { name: 'Copy of your data' }).click();
	await page.getByRole('button', { name: 'Email me a download link' }).click();
	const prompt = page.getByRole('dialog', { name: "Confirm it's you" });
	await prompt.getByLabel('Password', { exact: true }).fill(MOCK_PASSWORD);
	await prompt.getByRole('button', { name: 'Confirm' }).click();
	await expect(page.getByRole('status').filter({ hasText: 'Request sent' })).toBeVisible();
	await expect(notice(page)).toBeVisible();
});

test('a held player can sign out from the notice', async ({ page }) => {
	await signIn(page, AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD);
	await notice(page).getByRole('button', { name: 'Sign out' }).click();
	await expect(page).toHaveURL(/\/account\/login$/);
	await expect(notice(page)).toHaveCount(0);
});

test('at 320px, keyboard only: tick both and accept', async ({ page }) => {
	await page.setViewportSize({ width: 320, height: 720 });
	await signIn(page, AGREEMENTS_BOTH_EMAIL, MOCK_PASSWORD);
	const held = notice(page);
	await expect(held).toBeVisible();
	const scroll = await page.evaluate(() => ({
		width: document.documentElement.scrollWidth,
		client: document.documentElement.clientWidth
	}));
	expect(scroll.width).toBeLessThanOrEqual(scroll.client);

	const terms = held.getByRole('checkbox', { name: /Terms of Service/ });
	await tabTo(page, terms);
	await page.keyboard.press('Space');
	const privacy = held.getByRole('checkbox', { name: /Privacy Policy/ });
	await tabTo(page, privacy);
	await page.keyboard.press('Space');
	await tabTo(page, held.getByRole('button', { name: 'Accept' }));
	await page.keyboard.press('Enter');
	await expect(held).toBeHidden();
});
