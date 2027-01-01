import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	GRANTED_CLUB,
	MOCK_PASSWORD,
	PLAYERS,
	TARNWICK_CLUB,
	VERIFIED_EMAIL,
	WARDEN_EMAIL
} from '../src/lib/mocks/fixtures';
import { setClubs } from './club-members';
import { signIn, signInWithCode } from './helpers';

// Your clubs, last on Home and as links on Simple Home (frontend#993). Runs against
// PUBLIC_API_MOCK=all, mostly as Tamsin Vale (player@example.com). Made-up clubs and players only.

const CLUB = `/clubs/${GRANTED_CLUB}`;
const NAME = 'Juniper Court Club';
const OTHER_NAME = 'Tarnwick Paddle Club';
const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const UNREACHED = "We can't load your clubs right now.";

const section = (page: Page) => page.getByRole('region', { name: 'Your clubs', exact: true });
/** Every link to a club's page, in either view. */
const links = (page: Page) => page.locator('#main a[href^="/clubs/"]');
const h1 = (page: Page) => page.getByRole('heading', { level: 1 });
const simple = (page: Page) => page.evaluate(() => localStorage.setItem('simple-view', 'on'));

/** Home, or Simple Home, with everything it waits for. */
async function openHome(page: Page) {
	await page.goto('/');
	await expect(
		page.getByTestId('player-matches').or(page.getByRole('link', { name: 'Find a player' }))
	).toBeVisible();
}

/** How often the player's clubs are read, from this call on. */
function clubReads(page: Page) {
	const reads: string[] = [];
	page.on('request', (request) => {
		if (new URL(request.url()).pathname === '/api/v1/me/clubs') reads.push(request.method());
	});
	return reads;
}

/** Each read of the clubs fails while `window.failClubs` is true. */
const failClubs = (page: Page) =>
	page.addInitScript(() => {
		const state = window as unknown as { failClubs: boolean };
		state.failClubs = true;
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const { pathname } = new URL(input instanceof Request ? input.url : input, location.href);
			const answer = await real(input, init);
			return pathname === '/api/v1/me/clubs' && state.failClubs
				? new Response('{}', { status: 500 })
				: answer;
		};
	});
const readsAgain = (page: Page) =>
	page.evaluate(() => {
		(window as unknown as { failClubs: boolean }).failClubs = false;
	});

for (const view of ['standard', 'simple'] as const) {
	test(`a club shows on Home after a join, and goes after a leave (${view})`, async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		if (view === 'simple') await simple(page);
		await openHome(page);
		await expect(links(page)).toHaveCount(0);
		await expect(page.getByText(/your clubs?/i)).toHaveCount(0);

		await page.goto(CLUB);
		await page.getByRole('button', { name: `Join ${NAME}`, exact: true }).click();
		await page.getByRole('alertdialog').getByRole('button', { name: 'Join' }).click();
		await expect(page.getByTestId('membership-status')).toHaveText(`You joined ${NAME}.`);

		// By a link, so the app itself stays open.
		const home = page.getByRole('link', { name: view === 'simple' ? 'Back to Home' : 'Home' });
		const reads = clubReads(page);
		await home.filter({ visible: true }).first().click();
		await expect(links(page)).toHaveCount(1);
		expect(reads).toEqual(['GET']);
		await links(page).click();
		await expect(page).toHaveURL(CLUB);
		await expect(h1(page)).toHaveText(NAME);

		await page.getByRole('button', { name: `Leave ${NAME}`, exact: true }).click();
		await page.getByRole('alertdialog').getByRole('button', { name: 'Leave' }).click();
		await expect(page.getByTestId('membership-status')).toHaveText(`You left ${NAME}.`);
		await openHome(page);
		await expect(links(page)).toHaveCount(0);
	});

	test(`Back returns to the place of the club on Home (${view})`, async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 500 });
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await setClubs(page, [GRANTED_CLUB, TARNWICK_CLUB], GRANTED_CLUB);
		if (view === 'simple') await simple(page);
		await openHome(page);
		const last = links(page).last();
		await last.scrollIntoViewIfNeeded();
		const before = await page.evaluate(() => window.scrollY);
		expect(before).toBeGreaterThan(100);
		await last.click();
		await expect(h1(page)).toHaveText(OTHER_NAME);
		await page.goBack();
		await expect(last).toBeInViewport({ ratio: 1 });
		await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(before);
	});

	test(`a failed read of the clubs hides nothing else, and Try again brings them (${view})`, async ({
		page
	}) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		await setClubs(page, [GRANTED_CLUB], null);
		if (view === 'simple') await simple(page);
		await failClubs(page);
		await openHome(page);
		await expect(page.getByText(UNREACHED)).toBeVisible();
		await expect(links(page)).toHaveCount(0);
		const again = page.getByRole('button', { name: 'Try again', exact: true });
		await again.click();
		await expect(again).toHaveAttribute('aria-busy', 'false');
		await expect(again).toBeFocused();
		await readsAgain(page);
		await again.press('Enter');
		await expect(links(page)).toHaveCount(1);
		await expect(page.getByText(UNREACHED)).toHaveCount(0);
		await expect(view === 'simple' ? links(page) : section(page)).toBeFocused();
	});

	test(`Try again that finds no clubs puts focus on the title (${view})`, async ({ page }) => {
		await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
		if (view === 'simple') await simple(page);
		await failClubs(page);
		await openHome(page);
		await expect(page.getByText(UNREACHED)).toBeVisible();
		await readsAgain(page);
		await page.getByRole('button', { name: 'Try again', exact: true }).press('Enter');
		await expect(page.getByText(UNREACHED)).toHaveCount(0);
		await expect(h1(page)).toBeFocused();
	});
}

test('Home ends with the clubs, the home club first', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await setClubs(page, [GRANTED_CLUB, TARNWICK_CLUB], TARNWICK_CLUB);
	await openHome(page);
	const rows = section(page).getByRole('listitem');
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(0)).toContainText(OTHER_NAME);
	await expect(rows.nth(0)).toContainText('Home club');
	await expect(rows.nth(0)).toContainText('Tarnwick, North Fen');
	await expect(rows.nth(1)).toContainText(NAME);
	await expect(rows.nth(1)).not.toContainText('Home club');
	await expect(page.getByRole('heading', { level: 2 }).last()).toHaveText('Your clubs');
});

test("a player's page has no clubs and asks for none, your own included", async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await setClubs(page, [GRANTED_CLUB], GRANTED_CLUB);
	const reads = clubReads(page);
	const oren = PLAYERS.find((p) => p.key === 'oren')!;
	for (const [code, heading] of [
		[tamsin.code, 'own-profile-note'],
		[oren.code, 'ratings']
	]) {
		await page.goto(`/players/${code}`);
		await expect(page.getByTestId(heading)).toBeVisible();
		await expect(page.getByTestId('player-matches')).toBeVisible();
		await page.waitForLoadState('networkidle');
		await expect(links(page)).toHaveCount(0);
		await expect(section(page)).toHaveCount(0);
	}
	expect(reads).toEqual([]);
});

test('an admin who is no member has no clubs on Home', async ({ page }) => {
	await signInWithCode(page, WARDEN_EMAIL);
	await openHome(page);
	await expect(links(page)).toHaveCount(0);
	// They do manage one.
	await page.goto('/organizer');
	await expect(
		page.getByRole('region', { name: 'Clubs' }).getByRole('link', { name: NAME })
	).toBeVisible();
});
