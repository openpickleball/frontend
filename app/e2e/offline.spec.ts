import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import {
	accountButton,
	accountRow,
	onlyByButton,
	openAccountMenu,
	openFromNav,
	signIn,
	submitSignIn
} from './helpers';

// The offline match queue (frontend#33), against PUBLIC_API_MOCK=all. The mocks fail every API
// call while the browser is offline, as a lost connection does (src/lib/mocks/browser.ts).

const codeOf = (key: string) => PLAYERS.find((p) => p.key === key)!.code;
const MATCH_URL = /\/matches\/M-[0-9A-Z]{4}-[0-9A-Z]{4}-[0-9A-Z]{4}$/;

async function openRecord(page: Page) {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/record');
	await expect(page.getByTestId('chip')).toHaveText(codeOf('tamsin'));
}

async function addPlayer(page: Page, label: string, code: string) {
	const field = page.getByLabel(label);
	await field.fill(code);
	await field.blur();
	await expect(page.getByTestId('chip').filter({ hasText: code })).toBeVisible();
}

async function recordWhileOffline(page: Page) {
	await page.context().setOffline(true);
	await addPlayer(page, 'Your partner: name or OPEN Code', codeOf('oren'));
	await addPlayer(page, 'First opponent: name or OPEN Code', codeOf('kit'));
	await addPlayer(page, 'Second opponent: name or OPEN Code', codeOf('bea'));
	await page.getByLabel("Game 1, your team's points").fill('11');
	await page.getByLabel("Game 1, opponents' points").fill('4');
	await page.getByRole('button', { name: 'Record and confirm score' }).click();
	await expect(page.getByText(/Match saved on this device/)).toBeVisible();
	await expect(page).toHaveURL(/\/$/);
}

const waiting = (page: Page) => page.getByTestId('queue-waiting');

test('a match recorded offline waits on the device, then is sent when back online', async ({
	page
}) => {
	await openRecord(page);
	await recordWhileOffline(page);

	await expect(waiting(page)).toContainText('1 match waiting to send');
	await expect(waiting(page)).toContainText(
		"It's saved on this device. We'll send it when you're back online."
	);

	await page.context().setOffline(false);
	await expect(page.getByText('Your match was sent')).toBeVisible();
	await expect(waiting(page)).toHaveCount(0);

	await page.getByRole('button', { name: 'View', exact: true }).click();
	await expect(page).toHaveURL(MATCH_URL);
	await expect(page.getByRole('heading', { name: 'Waiting for the other team' })).toBeVisible();
});

// A weak connection (frontend#1060): the browser says it is online, and no request gets an answer.
async function recordOnWeakSignal(page: Page) {
	await recordWhileOffline(page);
	await page.evaluate(() => window.__openMock!.noAnswer(true));
	await page.context().setOffline(false);
	await expect(waiting(page)).toContainText(
		"We couldn't send it yet. We'll keep trying while the app is open."
	);
}

test('a match that got no answer while online is sent with Send now', async ({ page }) => {
	await openRecord(page);
	await onlyByButton(page);
	await recordOnWeakSignal(page);
	await page.evaluate(() => window.__openMock!.noAnswer(false));
	await waiting(page).getByRole('button', { name: 'Send now' }).click();
	await expect(page.getByText('Your match was sent')).toBeVisible();
	await expect(waiting(page)).toHaveCount(0);
});

test('a match that got no answer while online is sent by itself', async ({ page }) => {
	await page.clock.install();
	await openRecord(page);
	await recordOnWeakSignal(page);
	await expect(waiting(page).getByRole('button', { name: 'Send now' })).toBeVisible();
	await page.evaluate(() => window.__openMock!.noAnswer(false));
	// Longer than the longest wait between two tries, so it doesn't matter how many failed.
	await page.clock.fastForward(61_000);
	await expect(page.getByText('Your match was sent')).toBeVisible();
	await expect(waiting(page)).toHaveCount(0);
});

test('a waiting match is not sent as an account that signed in in another tab', async ({
	page
}) => {
	// Another tab shares the cookie, so the backend answers this one as the other account.
	const signedInAs = (email: string) =>
		page.evaluate((next) => {
			window.__openMock!.edit((state) => void (state.session!.email = next));
			window.__openMock!.noAnswer(false);
		}, email);
	const recorded = () =>
		page.evaluate(() => {
			let count = 0;
			window.__openMock!.edit((state) => void (count = state.matches.length));
			return count;
		});
	await page.clock.install();
	await openRecord(page);
	await recordOnWeakSignal(page);
	const before = await recorded();
	// One who plays in the match, so OPEN would take it from them.
	await signedInAs('oren@example.com');
	await page.clock.fastForward(61_000);
	// The page follows the account that is signed in, which has no match waiting.
	await expect(waiting(page)).toHaveCount(0);
	expect(await recorded()).toBe(before);
	await expect(page.getByText('Your match was sent')).toHaveCount(0);

	// Its own account sends it.
	await signedInAs(VERIFIED_EMAIL);
	await page.reload();
	await expect(page.getByText('Your match was sent')).toBeVisible();
	expect(await recorded()).toBe(before + 1);
});

// The same teams again on one day (frontend#783).
const question = (page: Page) => page.getByTestId('same-teams');

/** One match sent, then the same one recorded offline and the connection back: the app asks. */
async function queueSameTeams(page: Page) {
	await openRecord(page);
	await recordWhileOffline(page);
	await page.context().setOffline(false);
	await expect(waiting(page)).toHaveCount(0);
	await page.goto('/record');
	await expect(page.getByTestId('chip')).toHaveText(codeOf('tamsin'));
	await recordWhileOffline(page);
	await page.context().setOffline(false);
	await expect(question(page)).toContainText('Did you play these teams again?');
	await expect(question(page).getByRole('listitem')).toHaveText('11-4 · Waiting for confirmation');
}

test('a queued match of the same teams asks, after a reload too, and Yes sends it', async ({
	page
}) => {
	await queueSameTeams(page);
	await page.reload();
	await expect(question(page).getByRole('link', { name: '11-4' })).toBeVisible();
	await expect(waiting(page)).toHaveCount(0);
	const results = await new AxeBuilder({ page })
		.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
		.analyze();
	expect(results.violations).toEqual([]);

	await question(page).getByRole('button', { name: 'Yes, we played again' }).click();
	await expect(page.getByText('Your match was sent')).toBeVisible();
	await expect(question(page)).toHaveCount(0);
	const sent = await page.evaluate(() => {
		let count = 0;
		window.__openMock!.edit((state) => {
			count = state.matches.filter((match) => match.anotherMatch).length;
		});
		return count;
	});
	expect(sent).toBe(1);
});

test('No on a queued match deletes it from the device and opens the one there', async ({
	page
}) => {
	await queueSameTeams(page);
	const href = await question(page).getByRole('link').getAttribute('href');
	await question(page).getByRole('button', { name: "No, it's the same match" }).click();
	await expect(page).toHaveURL(new RegExp(`${href}$`));
	await expect(question(page)).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Waiting for the other team' })).toBeVisible();
	await expect(question(page)).toHaveCount(0);
});

test('opening Record with no connection keeps the code from this visit', async ({ page }) => {
	await openRecord(page);
	// Leave the page and come back with the connection gone. The page asks for the code again,
	// gets no answer and keeps the one it has (frontend#249).
	await page.getByRole('link', { name: /^Home/ }).filter({ visible: true }).click();
	await page.context().setOffline(true);
	await openFromNav(page, 'Record a match');
	await expect(page.getByTestId('chip')).toHaveText(codeOf('tamsin'));
	await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
	await recordWhileOffline(page);
	await expect(waiting(page)).toContainText('1 match waiting to send');
});

test('sign out warns before it deletes unsent matches', async ({ page }) => {
	// The account menu has Sign out from 1024px, so no page has to load while offline. The mock build
	// has no app shell worker to serve one.
	await page.setViewportSize({ width: 1280, height: 800 });
	await openRecord(page);
	await recordWhileOffline(page);

	await openAccountMenu(page);
	await accountRow(page, 'Sign out').click();
	const dialog = page.getByRole('alertdialog');
	await expect(dialog.getByText("1 match hasn't been sent yet.", { exact: false })).toBeVisible();
	await dialog.getByRole('button', { name: 'Stay signed in' }).click();
	await expect(dialog).toHaveCount(0);
	// Focus goes back to the account button, not the page body.
	await expect(accountButton(page)).toBeFocused();
	await expect(waiting(page)).toContainText('1 match waiting to send');
});

test('a session that ends with a match queued keeps the match, and sends it after sign-in', async ({
	page
}) => {
	await openRecord(page);
	await recordWhileOffline(page);
	await expect(waiting(page)).toContainText('1 match waiting to send');

	// The session ends while offline (7 days unused or 30 days since sign-in): the backend
	// forgets it.
	await page.evaluate(() =>
		(window as unknown as { __openMock: { reset: () => void } }).__openMock.reset()
	);
	// Back online, the queue tries to send, gets a 401, and the app sends the player to sign in
	// on its own. They were home, which is where sign-in goes anyway, so there is no `next`.
	await page.context().setOffline(false);
	await expect(page).toHaveURL(/\/account\/login$/);
	await expect(page.getByText('You were signed out.')).toBeVisible();

	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await expect(page).toHaveURL(/\/$/);

	// The match was kept on the device and goes out now that the player is back.
	await expect(page.getByText('Your match was sent')).toBeVisible();
	await expect(waiting(page)).toHaveCount(0);
	await page.getByRole('button', { name: 'View', exact: true }).click();
	await expect(page).toHaveURL(MATCH_URL);
});

// A well-formed code that no player has: the backend answers 422 once it is sent.
const NOBODY = buildCode('player', 'QQQQQQQ');

/** Record a singles match against NOBODY offline, then go online so the backend refuses it. */
async function queueRefused(page: Page) {
	await page.context().setOffline(true);
	await page.getByRole('radio', { name: 'Singles' }).click();
	await addPlayer(page, 'Your opponent: name or OPEN Code', NOBODY);
	await page.getByLabel("Game 1, your team's points").fill('11');
	await page.getByLabel("Game 1, opponents' points").fill('5');
	await page.getByRole('button', { name: 'Record and confirm score' }).click();
	await expect(waiting(page)).toContainText('1 match waiting to send');
	await page.context().setOffline(false);
	const refused = page.getByTestId('queue-refused');
	await expect(refused).toContainText("This match wasn't recorded");
	await expect(refused).toContainText('No player has this OPEN Code.');
	return refused;
}

test('a queued match the backend refuses can be fixed and recorded again', async ({ page }) => {
	await openRecord(page);
	const refused = await queueRefused(page);

	await refused.getByRole('button', { name: 'Fix and record again' }).click();
	await expect(page).toHaveURL(/\/record\?fix=/);
	await expect(page.getByText('Fix 1 thing to record this match')).toBeVisible();
	await page.getByRole('button', { name: `Remove ${NOBODY}` }).click();
	await addPlayer(page, 'Your opponent: name or OPEN Code', codeOf('kit'));
	await page.getByRole('button', { name: 'Record and confirm score' }).click();

	await expect(page).toHaveURL(MATCH_URL);
	await expect(page.getByTestId('queue-refused')).toHaveCount(0);
});

for (const scheme of ['dark', 'light'] as const) {
	test(`the queue notice has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await openRecord(page);
		await recordWhileOffline(page);
		await expect(waiting(page)).toBeVisible();

		// Axe reads the toast's colors mid fade-in otherwise.
		await page.waitForFunction(() =>
			document.getAnimations().every((animation) => animation.playState !== 'running')
		);
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});

	test(`a refused match has no WCAG 2.1 AA violations (${scheme})`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await openRecord(page);
		await queueRefused(page);

		// Axe reads the toast's colors mid fade-in otherwise.
		await page.waitForFunction(() =>
			document.getAnimations().every((animation) => animation.playState !== 'running')
		);
		const results = await new AxeBuilder({ page })
			.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
			.analyze();
		expect(results.violations).toEqual([]);
	});
}
