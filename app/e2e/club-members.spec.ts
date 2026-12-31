import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	GRANTED_CLUB,
	MOCK_PASSWORD,
	PLAYERS,
	TARNWICK_CLUB,
	VERIFIED_EMAIL
} from '../src/lib/mocks/fixtures';
import { addMembers, setClubs } from './club-members';
import { clientNav, expectNoAxeViolations, expectNoSidewaysScroll, signIn, tabTo } from './helpers';

// The members of a club on its page (frontend#993): the list, Show more, the search and Back. Runs
// against PUBLIC_API_MOCK=all as Tamsin Vale (player@example.com). Made-up clubs and players only.

const CLUB = `/clubs/${GRANTED_CLUB}`;
const MEMBERS = `/api/v1${CLUB}/members`;
const oren = PLAYERS.find((p) => p.key === 'oren')!;

const section = (page: Page) => page.getByRole('region', { name: 'Members' });
const rows = (page: Page) => section(page).getByRole('listitem');
const box = (page: Page) => page.getByRole('searchbox', { name: 'Search members by name' });
const more = (page: Page) => page.getByRole('button', { name: 'Show more' });
const status = (page: Page) => page.getByTestId('members-status');

/** The query of each read of the members. */
function reads(page: Page): string[] {
	const sent: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		if (pathname === MEMBERS) sent.push(search);
	});
	return sent;
}

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('each name leads to the profile, with nothing else about the player', async ({ page }) => {
	await page.goto(CLUB);
	const row = rows(page).filter({ hasText: oren.displayName });
	await expect(row).toHaveText(/^\s*OQ\s*Oren Quill\s*$/);
	// Hidden members get no word: an inactive account and a player aged 13 to 17 are in the club.
	expect(await page.getByRole('main').innerText()).not.toMatch(/Saul|Juniper [^C]|hidden|missing/);
	await row.getByRole('link').click();
	await expect(page).toHaveURL(`/players/${oren.code}`);
});

test('Show more goes on where the list ended, with the keyboard', async ({ page }) => {
	await addMembers(page, 25);
	await page.goto(CLUB);
	await expect(rows(page)).toHaveCount(20);
	await expect(page.getByText('31 members', { exact: true })).toBeVisible();
	await tabTo(page, more(page), { max: 60 });
	await page.keyboard.press('Enter');
	await expect(rows(page).nth(20).getByRole('link')).toBeFocused();
	await expect(rows(page)).toHaveCount(31);
	await expect(more(page)).toHaveCount(0);
});

test('the search narrows the list, and what is typed stays on the page', async ({ page }) => {
	const TEXT = 'Quil';
	const logged: string[] = [];
	// The mocks log each call in a closed group of their own. Nothing else may name what is typed.
	let inGroup = false;
	page.on('console', (message) => {
		if (message.type() === 'startGroupCollapsed') inGroup = true;
		if (!inGroup) logged.push(message.text());
		if (message.type() === 'endGroup') inGroup = false;
	});
	const sent = reads(page);
	await page.goto(CLUB);
	await expect(rows(page).first()).toBeVisible();
	const all = await rows(page).count();
	await box(page).pressSequentially(TEXT);
	await expect(status(page)).toHaveText('1 name matches.');
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page)).toContainText('Oren Quill');

	const kept = await page.evaluate(() =>
		JSON.stringify([
			location.href,
			{ ...localStorage },
			// The mocks keep their own copy of their made-up data here, with every name in it.
			Object.entries({ ...sessionStorage }).filter(([key]) => !key.includes('mock')),
			history.state
		])
	);
	expect(kept).not.toMatch(/quil/i);
	expect(logged.join('\n')).not.toMatch(/quil/i);

	await box(page).fill('nobody here');
	await expect(status(page)).toHaveText('No name in this list matches.');
	await expect(rows(page)).toHaveCount(0);
	const before = sent.length;
	await box(page).fill('no');
	await expect(rows(page)).toHaveCount(all);
	await expect(status(page)).toBeEmpty();
	expect(sent).toHaveLength(before);
	expect(sent.slice(0, 2)).toEqual(['', `?q=${TEXT}`]);
});

test('says when to try again past the limit, and keeps the rest of the page', async ({ page }) => {
	await page.goto(CLUB);
	await expect(rows(page).first()).toBeVisible();
	await page.evaluate(async (path) => {
		for (let i = 0; i < 30; i++) await fetch(path);
	}, MEMBERS);
	await box(page).fill('quill');
	await expect(section(page).getByRole('alert')).toContainText('Too many requests. Try again in');
	await expect(page.getByRole('button', { name: 'Share' })).toBeVisible();
	// The whole list is still here, and needs no read.
	await box(page).fill('');
	await expect(rows(page).first()).toBeVisible();
	await expect(section(page).getByRole('alert')).toHaveCount(0);
});

test('Back brings the search, every row and the place on the page, with no read', async ({
	page
}) => {
	await addMembers(page, 25);
	await page.goto(CLUB);
	await box(page).fill('zane');
	await expect(status(page)).toHaveText('25 names match.');
	await more(page).click();
	await expect(rows(page)).toHaveCount(25);
	const sent = reads(page);
	const last = rows(page).nth(22);
	await last.scrollIntoViewIfNeeded();
	const place = await page.evaluate(() => window.scrollY);
	expect(place).toBeGreaterThan(500);
	await last.getByRole('link').click();
	await expect(page).toHaveURL(/\/players\/P-/);
	await page.goBack();
	await expect(rows(page)).toHaveCount(25);
	await expect(box(page)).toHaveValue('zane');
	await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(place - 50);
	expect(sent).toEqual([]);

	// A new visit starts from the first page.
	await clientNav(page, '/players');
	await expect(page).toHaveURL('/players');
	await clientNav(page, CLUB);
	await expect(rows(page)).toHaveCount(20);
	await expect(box(page)).toHaveValue('');
});

test('Back after joining another club reads the list again', async ({ page }) => {
	await page.goto(CLUB);
	await box(page).fill('quill');
	await expect(rows(page)).toHaveCount(1);
	await clientNav(page, `/clubs/${TARNWICK_CLUB}`);
	await page.getByRole('button', { name: /^Join Tarnwick/ }).click();
	await page.getByRole('alertdialog').getByRole('button', { name: 'Join' }).click();
	await expect(page.getByTestId('membership-status')).toHaveText(/^You joined/);
	const sent = reads(page);
	await page.goBack();
	await expect(page).toHaveURL(CLUB);
	await expect(rows(page)).not.toHaveCount(1);
	await expect(box(page)).toHaveValue('');
	expect(sent).toEqual(['']);
});

test("a member's page sends no read twice as it opens", async ({ page }) => {
	await setClubs(page, [GRANTED_CLUB], GRANTED_CLUB);
	const sent: string[] = [];
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (pathname.startsWith('/api/') && request.method() === 'GET') sent.push(pathname);
	});
	await page.goto(CLUB);
	await expect(page.getByRole('button', { name: /^Remove as home club/ })).toBeVisible();
	await page.waitForLoadState('networkidle');
	expect(sent.filter((path, index) => sent.indexOf(path) !== index)).toEqual([]);
	expect(sent).toContain('/api/v1/me/clubs');
});

for (const layout of ['standard', 'simple'] as const) {
	test(`a long name fits 320px with 200% text: ${layout} layout`, async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 700 });
		await addMembers(page, 25);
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
		await expect(rows(page)).toHaveCount(20);
		await expectNoSidewaysScroll(page);
		await box(page).fill('nobody here');
		await expect(status(page)).toHaveText('No name in this list matches.');
		await expectNoSidewaysScroll(page);
		await expectNoAxeViolations(page, { settle: 'finite' });
	});
}
