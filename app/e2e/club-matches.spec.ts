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
import { setClubMatches, setPrivacy } from './club-members';
import { clientNav, expectNoAxeViolations, expectNoSidewaysScroll, signIn, tabTo } from './helpers';

// The matches of a club on its page (frontend#993): the list, Show more, Back, and what Join says
// about them. Runs against PUBLIC_API_MOCK=all as Tamsin Vale (player@example.com). Made-up clubs,
// matches and players only.

const CLUB = `/clubs/${GRANTED_CLUB}`;
const MATCHES = `/api/v1${CLUB}/matches`;
const MEMBERS = `/api/v1${CLUB}/members`;
const RULE = 'Only confirmed matches where every player shows their clubs are listed here.';
const JOIN_LINE =
	"Matches you play at the club can also show here with your name, if every player in them shows their clubs. That's so whether you join or not.";
const oren = PLAYERS.find((p) => p.key === 'oren')!;

const section = (page: Page) => page.getByRole('region', { name: 'Matches', exact: true });
const rows = (page: Page) => section(page).getByRole('listitem');
const more = (page: Page) => section(page).getByRole('button', { name: 'Show more' });
const joinButton = (page: Page) => page.getByRole('button', { name: /^Join / });
const dialog = (page: Page) => page.getByRole('alertdialog');

/** The query of each read of the matches. */
function reads(page: Page): string[] {
	const sent: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		if (pathname === MATCHES) sent.push(search);
	});
	return sent;
}

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('lists the matches after the members, with no link, result or status', async ({ page }) => {
	await page.goto(CLUB);
	await expect(rows(page)).toHaveCount(1);
	await expect(section(page).getByText(RULE, { exact: true })).toBeVisible();
	await expect(rows(page)).toContainText('Doubles · Sun 25 Oct');
	await expect(rows(page)).toContainText('Larkspur Winter League');
	await expect(rows(page)).toContainText('Rosa Fenwick');
	await expect(section(page).getByRole('link')).toHaveCount(0);
	expect(await rows(page).innerText()).not.toMatch(
		/\b(won|lost|you|confirmed|rating|sent by|organized)\b/i
	);
	const titles = await page.getByRole('heading', { level: 2 }).allTextContents();
	expect(titles).toEqual(['Rankings', 'Members', 'Matches', 'Something wrong with this club?']);
});

test('a club with no match keeps the rule and says nothing of why', async ({ page }) => {
	await page.goto(`/clubs/${UNGRANTED_CLUB}`);
	await expect(section(page).getByText('No matches to show for this club.')).toBeVisible();
	await expect(section(page).getByText(RULE, { exact: true })).toBeVisible();
	await expect(rows(page)).toHaveCount(0);
});

test('Show more goes on where the list ended, with the keyboard', async ({ page }) => {
	await setClubMatches(page, 12);
	const sent = reads(page);
	await page.goto(CLUB);
	await expect(rows(page)).toHaveCount(5);
	await tabTo(page, more(page), { max: 60 });
	for (const [count, first] of [
		[10, 5],
		[12, 10]
	]) {
		await tabTo(page, more(page), { max: 60, checkFirst: true });
		await page.keyboard.press('Enter');
		await expect(rows(page)).toHaveCount(count);
		await expect(rows(page).nth(first).getByTestId('feed-row')).toBeFocused();
	}
	await expect(more(page)).toHaveCount(0);
	expect(sent.map((query) => new URLSearchParams(query).get('offset') ?? '0')).toEqual([
		'0',
		'5',
		'10'
	]);
});

test('a join and a leave keep the rows and read nothing again', async ({ page }) => {
	await setClubMatches(page, 7);
	await page.goto(CLUB);
	await more(page).click();
	await expect(rows(page)).toHaveCount(7);
	const sent = reads(page);
	await joinButton(page).click();
	await expect(dialog(page)).toContainText(JOIN_LINE);
	await dialog(page).getByRole('button', { name: 'Join' }).click();
	await expect(page.getByTestId('membership-status')).toHaveText(/^You joined/);
	await expect(rows(page)).toHaveCount(7);
	await page.getByRole('button', { name: /^Leave / }).click();
	await dialog(page).getByRole('button', { name: 'Leave' }).click();
	await expect(joinButton(page)).toBeFocused();
	await expect(rows(page)).toHaveCount(7);
	expect(sent).toEqual([]);
});

test('Back brings every row and the place on the page, with no read, until a setting changes', async ({
	page
}) => {
	await setClubMatches(page, 7);
	await page.goto(CLUB);
	await more(page).click();
	await expect(rows(page)).toHaveCount(7);
	const sent = reads(page);
	await rows(page).last().scrollIntoViewIfNeeded();
	const place = await page.evaluate(() => window.scrollY);
	expect(place).toBeGreaterThan(300);
	await clientNav(page, `/players/${oren.code}`);
	await expect(page.getByRole('heading', { level: 1, name: 'Oren Quill' })).toBeVisible();
	await page.goBack();
	await expect(rows(page)).toHaveCount(7);
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(place - 50);
	expect(sent).toEqual([]);

	// Their clubs are hidden from here on, so the club lists none of their matches.
	await clientNav(page, '/profile/privacy');
	const clubs = page.getByRole('switch', { name: 'Clubs' });
	// The switch moves before the backend has answered, and Back must come after the answer.
	const saved = page.waitForResponse(
		(answer) => answer.request().method() === 'PATCH' && answer.url().endsWith('/api/v1/me/player')
	);
	await clubs.click();
	expect((await saved).ok()).toBe(true);
	await expect(clubs).not.toBeChecked();
	await expect(clubs).toHaveAccessibleDescription(
		/You're in no club's list of members, rankings or matches\./
	);
	await page.goBack();
	await expect(section(page).getByText('No matches to show for this club.')).toBeVisible();
	expect(sent).toHaveLength(1);
});

for (const search of ['signed_in', 'private']) {
	test(`Join asks again when another tab turned the clubs on meanwhile (search ${search})`, async ({
		page
	}) => {
		await setPrivacy(page, { club: 'private', search });
		await page.goto(CLUB);
		const sent: string[] = [];
		page.on('request', (request) => {
			if (request.method() === 'PUT') sent.push(new URL(request.url()).pathname);
		});
		await joinButton(page).click();
		await expect(dialog(page)).toContainText(
			"Your clubs are hidden, so you won't be in the club's list of members or its matches."
		);
		await expect(dialog(page)).not.toContainText(JOIN_LINE);
		await setPrivacy(page, { club: 'signed_in' });
		await dialog(page).getByRole('button', { name: 'Join' }).click();
		await expect(dialog(page)).toContainText(JOIN_LINE);
		expect(sent).toEqual([]);
		await dialog(page).getByRole('button', { name: 'Join' }).click();
		await expect(page.getByTestId('membership-status')).toHaveText(/^You joined/);
		expect(sent).toEqual([`/api/v1${CLUB}/membership`]);
	});
}

test('says when to try again past the shared limit, and keeps the rest of the page', async ({
	page
}) => {
	await setClubMatches(page, 7);
	await page.goto(CLUB);
	await expect(rows(page)).toHaveCount(5);
	await page.evaluate(async (path) => {
		for (let i = 0; i < 30; i++) await fetch(path);
	}, MEMBERS);
	await more(page).click();
	await expect(section(page).getByRole('alert')).toContainText("More matches didn't load.");
	await expect(section(page).getByRole('alert')).toContainText('Too many requests. Try again in');
	await expect(rows(page)).toHaveCount(5);
	// A new visit has no rows to keep.
	await clientNav(page, `/clubs/${TARNWICK_CLUB}`);
	await expect(section(page).getByRole('alert')).toContainText('Too many requests. Try again in');
	await expect(section(page).getByText(RULE, { exact: true })).toBeVisible();
	await expect(page.getByRole('button', { name: 'Share' })).toBeVisible();
});

for (const layout of ['standard', 'simple'] as const) {
	for (const scheme of ['light', 'dark'] as const) {
		test(`fits 320px with 200% text and passes axe (${layout}, ${scheme})`, async ({ page }) => {
			await page.emulateMedia({ colorScheme: scheme });
			await page.setViewportSize({ width: 320, height: 700 });
			await setClubMatches(
				page,
				7,
				'Larkspurandjuniperwinterleaguechampionship of the Lower Valley'
			);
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
			await expect(rows(page)).toHaveCount(5);
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
			await page.goto(`/clubs/${UNGRANTED_CLUB}`);
			await expect(section(page).getByText('No matches to show for this club.')).toBeVisible();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}
