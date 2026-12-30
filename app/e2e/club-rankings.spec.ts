import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	GRANTED_CLUB,
	MOCK_PASSWORD,
	PLAYERS,
	TARNWICK_CLUB,
	UNGRANTED_CLUB,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { addRanked, setPrivacy } from './club-members';
import { clientNav, expectNoAxeViolations, expectNoSidewaysScroll, signIn, tabTo } from './helpers';

// The rankings of a club on its page (frontend#993): the list, the pick in the address, Show more,
// Back, and what Join says about them. Runs against PUBLIC_API_MOCK=all as Tamsin Vale
// (player@example.com). Made-up clubs and players only.

const CLUB = `/clubs/${GRANTED_CLUB}`;
const RANKINGS = `/api/v1${CLUB}/rankings`;
const MEMBERS = `/api/v1${CLUB}/members`;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const RANKED =
	"Every signed-in player can see your name in the club's list of members. If you're in OPEN's rankings, they can also see you in the club's rankings, with your rating.";

const section = (page: Page) => page.getByRole('region', { name: 'Rankings' });
const rows = (page: Page) => section(page).getByRole('listitem');
const list = (page: Page, format: string) =>
	section(page).getByRole('list', { name: `${format} rankings` });
const radio = (page: Page, name: string) => section(page).getByRole('radio', { name });
const more = (page: Page) => section(page).getByRole('button', { name: 'Show more' });
const joinButton = (page: Page) => page.getByRole('button', { name: /^Join / });
const dialog = (page: Page) => page.getByRole('alertdialog');

/** The query of each read of the rankings. */
function reads(page: Page): string[] {
	const sent: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		if (pathname === RANKINGS) sent.push(search);
	});
	return sent;
}

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('ranks the members before their list, with one label, and leads to a profile', async ({
	page
}) => {
	await page.goto(CLUB);
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page)).toHaveText(/^\s*1\s*Oren Quill\s*3\.79\s*Reliable\s*$/);
	const titles = await page.getByRole('heading', { level: 2 }).allTextContents();
	expect(titles.slice(0, 2)).toEqual(['Rankings', 'Members']);
	await expect(page.getByRole('button', { name: /^Pilot rating/ })).toHaveCount(1);
	// Members with no settled rating, and hidden ones, get no word.
	expect(await page.getByRole('main').innerText()).not.toMatch(
		/Saul|hidden|missing|official|OPEN rating/i
	);
	await rows(page).getByRole('link').click();
	await expect(page).toHaveURL(`/players/${oren.code}`);
});

test('the pick is in the address, with no new history entry, and each format is read once', async ({
	page
}) => {
	const sent = reads(page);
	await page.goto('/players');
	await clientNav(page, CLUB);
	await expect(list(page, 'Doubles')).toBeVisible();
	await expect(page).toHaveURL(CLUB);
	expect(sent).toEqual(['?rating_format=doubles']);
	await radio(page, 'Singles').check({ force: true });
	await expect(rows(page)).toHaveCount(2);
	await expect(page).toHaveURL(`${CLUB}?format=singles`);
	await radio(page, 'Doubles').check({ force: true });
	await expect(rows(page)).toHaveCount(1);
	await expect(page).toHaveURL(CLUB);
	await radio(page, 'Singles').check({ force: true });
	await expect(page).toHaveURL(`${CLUB}?format=singles`);
	expect(sent).toEqual(['?rating_format=doubles', '?rating_format=singles']);

	await page.reload();
	await expect(list(page, 'Singles')).toBeVisible();
	await expect(radio(page, 'Singles')).toBeChecked();
	await expect(page).toHaveURL(`${CLUB}?format=singles`);
	expect(sent.slice(2)).toEqual(['?rating_format=singles']);
	await page.goBack();
	await expect(page).toHaveURL('/players');
	await page.goForward();
	await expect(list(page, 'Singles')).toBeVisible();
	await expect(page).toHaveURL(`${CLUB}?format=singles`);
});

test('a link to another club starts on Doubles', async ({ page }) => {
	await page.goto(`${CLUB}?format=singles`);
	await expect(list(page, 'Singles')).toBeVisible();
	await clientNav(page, `/clubs/${TARNWICK_CLUB}`);
	await expect(section(page).getByText('No Doubles rankings to show for this club.')).toBeVisible();
	await expect(page).toHaveURL(`/clubs/${TARNWICK_CLUB}`);
	await page.goBack();
	await expect(list(page, 'Singles')).toBeVisible();
	await expect(page).toHaveURL(`${CLUB}?format=singles`);
});

test('Show more goes on where the list ended, with the keyboard, down to the depth', async ({
	page
}) => {
	await addRanked(page, 110);
	await page.goto(CLUB);
	await expect(rows(page)).toHaveCount(25);
	await tabTo(page, more(page), { max: 60 });
	for (const count of [50, 75, 100]) {
		await tabTo(page, more(page), { max: 60, checkFirst: true });
		await page.keyboard.press('Enter');
		await expect(
			rows(page)
				.nth(count - 25)
				.getByRole('link')
		).toBeFocused();
		await expect(rows(page)).toHaveCount(count);
	}
	await expect(more(page)).toHaveCount(0);
	await expect(section(page).getByText('Rankings list at most the top 100 players.')).toBeVisible();
});

test('Back brings both formats, every row and the place on the page, with no read', async ({
	page
}) => {
	await addRanked(page, 40);
	await page.goto(CLUB);
	await more(page).click();
	await expect(rows(page)).toHaveCount(41);
	await radio(page, 'Singles').check({ force: true });
	await expect(list(page, 'Singles')).toBeVisible();
	await expect(page).toHaveURL(`${CLUB}?format=singles`);
	const sent = reads(page);
	const last = rows(page).nth(22);
	await last.scrollIntoViewIfNeeded();
	const place = await page.evaluate(() => window.scrollY);
	expect(place).toBeGreaterThan(500);
	await last.getByRole('link').click();
	await expect(page).toHaveURL(/\/players\/P-/);
	await page.goBack();
	await expect(list(page, 'Singles')).toBeVisible();
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(place - 50);
	await radio(page, 'Doubles').check({ force: true });
	await expect(rows(page)).toHaveCount(41);
	expect(sent).toEqual([]);
});

test('a join and a leave show what the backend ranks then', async ({ page }) => {
	await page.goto(CLUB);
	await radio(page, 'Singles').check({ force: true });
	await expect(rows(page)).toHaveCount(2);
	await radio(page, 'Doubles').check({ force: true });
	await expect(rows(page)).toHaveCount(1);
	const sent = reads(page);
	await joinButton(page).click();
	await expect(dialog(page)).toContainText(RANKED);
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(rows(page)).toHaveCount(2);
	await expect(rows(page).nth(1)).toContainText('Tamsin Vale');
	await expect(rows(page).nth(1).getByTestId('you-marker')).toBeVisible();
	expect(sent).toEqual(['?rating_format=doubles']);
	// The other format is read once it is picked again.
	await radio(page, 'Singles').check({ force: true });
	await expect(list(page, 'Singles')).toBeVisible();
	expect(sent).toEqual(['?rating_format=doubles', '?rating_format=singles']);
	await page.getByRole('button', { name: /^Leave / }).click();
	await dialog(page).getByRole('button', { name: 'Leave' }).click();
	await expect(joinButton(page)).toBeFocused();
	await radio(page, 'Doubles').check({ force: true });
	await expect(rows(page)).toHaveCount(1);
});

test('Join asks again when another tab turned rankings on meanwhile', async ({ page }) => {
	await setPrivacy(page, { ranking: 'private' });
	await page.goto(CLUB);
	const sent: string[] = [];
	page.on('request', (request) => {
		if (request.method() === 'PUT') sent.push(new URL(request.url()).pathname);
	});
	await joinButton(page).click();
	await expect(dialog(page)).toContainText('Every signed-in player can see your name');
	await expect(dialog(page)).not.toContainText('rankings');
	await setPrivacy(page, { ranking: 'signed_in' });
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(dialog(page)).toContainText(RANKED);
	expect(sent).toEqual([]);
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(page.getByTestId('membership-status')).toHaveText(/^You joined/);
	expect(sent).toEqual([`/api/v1${CLUB}/membership`]);
	await expect(rows(page)).toHaveCount(2);
});

test('says when to try again past the shared limit, and keeps the rest of the page', async ({
	page
}) => {
	await page.goto(CLUB);
	await expect(list(page, 'Doubles')).toBeVisible();
	await page.evaluate(async (path) => {
		for (let i = 0; i < 30; i++) await fetch(path);
	}, MEMBERS);
	await radio(page, 'Singles').check({ force: true });
	await expect(section(page).getByRole('alert')).toContainText('Too many requests. Try again in');
	await expect(page.getByRole('button', { name: 'Share' })).toBeVisible();
	await expect(page.getByRole('region', { name: 'Members' }).getByRole('listitem')).toHaveCount(6);
	await radio(page, 'Doubles').check({ force: true });
	await expect(list(page, 'Doubles')).toBeVisible();
});

for (const layout of ['standard', 'simple'] as const) {
	for (const scheme of ['light', 'dark'] as const) {
		test(`fits 320px with 200% text and passes axe (${layout}, ${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.setViewportSize({ width: 320, height: 700 });
			await addRanked(page, 110);
			await page.evaluate((code) => {
				window.__openMock!.edit((state) => {
					const player = state.players.find((p) => p.code === code)!;
					player.displayName = 'Orenwaldingtonshire Quillfeatherstonehaugh';
				});
			}, oren.code);
			if (layout === 'simple') await page.evaluate(() => localStorage.setItem('simple-view', 'on'));
			await page.addInitScript(() =>
				document.addEventListener('DOMContentLoaded', () => {
					document.documentElement.style.fontSize = '200%';
				})
			);
			await page.goto(CLUB);
			await expect(rows(page)).toHaveCount(25);
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
			await page.goto(`/clubs/${UNGRANTED_CLUB}?format=singles`);
			await expect(
				section(page).getByText('No Singles rankings to show for this club.')
			).toBeVisible();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}
