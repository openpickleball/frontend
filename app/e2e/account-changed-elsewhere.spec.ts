import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { signIn } from './helpers';

// Tabs share the session cookie. A tab left open for one player must not act as another who signed in
// in another tab. Runs against PUBLIC_API_MOCK=all. The mocks keep their state per tab, so the other
// tab's sign in is an edit of this one's. Every player and address is made up.

const oren = PLAYERS.find((player) => player.key === 'oren')!;
/** A made-up singles match that waits for Tamsin's team, as in matches.spec.ts. */
const WAITING = buildCode('match', '3FTB8ZRMK6P');
const codeOf = (key: string) => PLAYERS.find((player) => player.key === key)!.code;

/** Every change of the API or of the account from here on. */
function changes(page: Page) {
	const sent: string[] = [];
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (request.method() !== 'GET' && /^\/(api|_allauth)\//.test(pathname))
			sent.push(`${request.method()} ${pathname}`);
	});
	return sent;
}

const signsInElsewhere = (page: Page, email: string) =>
	page.evaluate(
		(email) => window.__openMock!.edit((state) => void (state.session!.email = email)),
		email
	);
const orenSignsInElsewhere = (page: Page) => signsInElsewhere(page, oren.accountEmail!);

const notice = (page: Page) => page.getByText(`You're now signed in as ${oren.accountEmail}`);

async function fillMatch(page: Page) {
	await page.goto('/record');
	await expect(page.getByTestId('chip')).toHaveText(codeOf('tamsin'));
	for (const [label, key] of [
		['Your partner: name or OPEN Code', 'oren'],
		['First opponent: name or OPEN Code', 'kit'],
		['Second opponent: name or OPEN Code', 'bea']
	]) {
		const field = page.getByLabel(label);
		await field.fill(codeOf(key));
		await field.blur();
		await expect(page.getByTestId('chip').filter({ hasText: codeOf(key) })).toBeVisible();
	}
	await page.getByLabel("Game 1, your team's points").fill('11');
	await page.getByLabel("Game 1, opponents' points").fill('4');
}

const record = (page: Page) => page.getByRole('button', { name: 'Record and confirm score' });

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('a new match is not sent, and the form is the other player’s own', async ({ page }) => {
	await fillMatch(page);
	await page.waitForLoadState('networkidle');
	const sent = changes(page);
	await orenSignsInElsewhere(page);
	await record(page).click();
	await expect(notice(page)).toBeVisible();
	await expect(page.getByTestId('chip')).toHaveText(oren.code);
	expect(sent).toEqual([]);
});

test('a match typed before the app comes back to the front cannot go out as the other player', async ({
	page
}) => {
	await fillMatch(page);
	await page.waitForLoadState('networkidle');
	const sent = changes(page);
	await orenSignsInElsewhere(page);
	// The bell's lists are read again after a minute, which asks who is signed in (frontend#1057).
	await page.evaluate(() => {
		const now = Date.now.bind(Date);
		Date.now = () => now() + 61_000;
		document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
	});
	await expect(notice(page)).toBeVisible();
	await expect(page.getByTestId('chip')).toHaveText(oren.code);
	await expect(page.getByLabel("Game 1, your team's points")).toHaveValue('');
	expect(sent).toEqual([]);
});

test('a waiting match is not sent, and waits for its own player', async ({ page }) => {
	await fillMatch(page);
	await page.context().setOffline(true);
	await record(page).click();
	await expect(page.getByTestId('queue-waiting')).toContainText('1 match waiting to send');
	const sent = changes(page);
	await orenSignsInElsewhere(page);
	await page.context().setOffline(false);
	await expect(notice(page)).toBeVisible();
	await expect(page.getByTestId('queue-waiting')).toHaveCount(0);
	expect(sent).toEqual([]);

	// Its own player signs in again: it is still on the device, and goes.
	await signsInElsewhere(page, VERIFIED_EMAIL);
	await page.reload();
	await expect(page.getByText('Your match was sent')).toBeVisible();
	expect(sent.filter((call) => call.startsWith('POST /api/v1/matches/'))).toHaveLength(1);
});

test('a privacy setting is not changed', async ({ page }) => {
	await page.goto('/profile/privacy');
	const toggle = page.getByRole('switch').and(page.locator(':enabled')).first();
	await expect(toggle).toBeVisible();
	await page.waitForLoadState('networkidle');
	const sent = changes(page);
	await orenSignsInElsewhere(page);
	await toggle.click();
	await expect(notice(page)).toBeVisible();
	expect(sent).toEqual([]);
});

test('the account of the other player is not deleted', async ({ page }) => {
	await page.goto('/profile/details');
	await page
		.getByRole('button', { name: /delete your account/i })
		.first()
		.click();
	const dialog = page.getByRole('alertdialog');
	await expect(dialog).toContainText(VERIFIED_EMAIL);
	await dialog.getByLabel('Type delete to confirm').fill('delete');
	await page.waitForLoadState('networkidle');
	const sent = changes(page);
	await orenSignsInElsewhere(page);
	await dialog.getByRole('button', { name: 'Delete account' }).click();
	await expect(notice(page)).toBeVisible();
	await expect(dialog).toHaveCount(0);
	expect(sent).toEqual([]);
});

test('a match is neither confirmed nor corrected', async ({ page }) => {
	await page.goto(`/matches/${WAITING}`);
	const confirm = page.getByRole('button', { name: 'Confirm score' });
	await expect(confirm).toBeVisible();
	await page.waitForLoadState('networkidle');
	const sent = changes(page);
	await orenSignsInElsewhere(page);
	await confirm.click();
	await expect(notice(page)).toBeVisible();
	expect(sent).toEqual([]);

	await signsInElsewhere(page, VERIFIED_EMAIL);
	await page.goto(`/matches/${WAITING}/correct`);
	await page.getByLabel("Game 3, your team's points").fill('11');
	await page.getByLabel("Game 3, opponents' points").fill('8');
	await page.waitForLoadState('networkidle');
	await orenSignsInElsewhere(page);
	const before = sent.length;
	await page.getByRole('button', { name: 'Save the correction' }).click();
	await expect(notice(page)).toBeVisible();
	expect(sent.slice(before)).toEqual([]);
});
