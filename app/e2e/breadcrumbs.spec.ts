import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
	GRANTED_CLUB,
	KEEPER_EMAIL,
	LARKSPUR,
	MALLOWFEN,
	MANAGER_EMAIL,
	MOCK_PASSWORD,
	ORGANIZER_EMAIL,
	PLAYERS,
	VERIFIED_EMAIL,
	WARDEN_EMAIL
} from '../src/lib/mocks/fixtures';
import { signIn, signInWithCode, signOut } from './helpers';
import { DURING, LEAGUE, UPLOAD, seedUpload, uploadedMatch } from './uploads';

// frontend#428 and #431. Runs against PUBLIC_API_MOCK=all, signed in as player@example.com
// (Tamsin Vale). Every player here is a made-up fixture player.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const kit = byKey('kit');
const tamsin = byKey('tamsin');

const trail = (page: Page) => page.getByRole('navigation', { name: 'Breadcrumb' });

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('from Players, the breadcrumb starts at Players and goes to /players', async ({ page }) => {
	await page.goto('/players');
	const box = page.getByRole('searchbox', { name: 'Name or OPEN Code' });
	await box.fill('ashd');
	await page.getByRole('main').getByRole('link', { name: kit.displayName }).click();
	await expect(page).toHaveURL(`/players/${kit.code}`);
	await trail(page).getByRole('link', { name: 'Players', exact: true }).click();
	await expect(page).toHaveURL('/players');
	// The browser's back button is what brings the search back.
	await page.goBack();
	await page.goBack();
	await expect(page).toHaveURL('/players?q=ashd');
	await expect(box).toHaveValue('ashd');
});

test('from a shared link, the breadcrumb starts at Players', async ({ page }) => {
	await page.goto(`/players/${kit.code}`);
	const back = trail(page).getByRole('link', { name: 'Players', exact: true });
	await expect(back).toHaveAttribute('href', '/players');
	await back.click();
	await expect(page).toHaveURL('/players');
});

// frontend#526 and #618. Every trail is built from the fixed parent tree, so following the step
// before the current page up and up can't loop. The walk ends at a page with no trail: a tab.

/**
 * Wait until every step has its name. The trail shows before the player's name has loaded, with a
 * placeholder in its place (frontend#638).
 */
async function named(page: Page) {
	await trail(page).waitFor();
	await expect(trail(page).locator('[data-slot="skeleton"]')).toHaveCount(0);
}

/** The trail's steps as text, the last one being the page. Read once every step has its name. */
async function steps(page: Page): Promise<string[]> {
	await named(page);
	return (await trail(page).getByRole('listitem').allInnerTexts())
		.map((text) => text.trim())
		.filter(Boolean);
}

/** The trail comes to these steps, no more and no fewer. Reads again until it does. */
async function expectSteps(page: Page, expected: string[]) {
	await expect.poll(() => steps(page)).toEqual(expected);
}

/** Follow the trail's parent (the link before the current page) until the page has no trail. */
async function walkUp(page: Page): Promise<string[]> {
	const seen: string[] = [];
	for (let step = 0; step < 8; step++) {
		const path = new URL(page.url()).pathname;
		expect(seen, `${path} came up twice`).not.toContain(path);
		seen.push(path);
		// A page without a trail is where the walk ends. Give a slow page time to show it.
		await trail(page)
			.waitFor({ timeout: 2000 })
			.catch(() => {});
		if ((await trail(page).count()) === 0) return seen;
		await named(page);
		const links = trail(page).getByRole('link');
		const parent = links.nth((await links.count()) - 1);
		await parent.click();
		await expect(page).not.toHaveURL(new RegExp(`${path}$`));
	}
	throw new Error(`Breadcrumbs did not end: ${seen.join(' > ')}`);
}

const mine = `/players/${tamsin.code}/matches`;

test.describe('breadcrumbs go up the fixed parent tree', () => {
	test('your Insights start at Home', async ({ page }) => {
		await page.goto(`/players/${tamsin.code}/insights`);
		await expectSteps(page, ['Home', 'Insights']);
	});

	// One test for each page, because every walk up waits 2 seconds at its end (frontend#962).
	for (const [sub, name] of [
		['/history', 'Rating history'],
		['/partners', 'Partners'],
		['/chance', 'Check your chance'],
		['/recap', 'Season recap'],
		['/recap/month', 'Month recap'],
		['/recap/events/E-SEED-0001', 'Event recap']
	]) {
		test(`your ${name} goes to your Insights, then Home`, async ({ page }) => {
			const mine = `/players/${tamsin.code}/insights`;
			await page.goto(`${mine}${sub}`);
			await expectSteps(page, ['Home', 'Insights', name]);
			expect(await walkUp(page)).toEqual([`${mine}${sub}`, mine, '/']);
		});
	}

	test('Find even teams goes to Check your chance, then your Insights', async ({ page }) => {
		const mine = `/players/${tamsin.code}/insights`;
		await page.goto(`${mine}/chance/teams`);
		await expectSteps(page, ['Home', 'Insights', 'Check your chance', 'Find even teams']);
		expect(await walkUp(page)).toEqual([`${mine}/chance/teams`, `${mine}/chance`, mine, '/']);
	});

	test('Community goes to your Insights, then Home', async ({ page }) => {
		await page.goto('/insights/community');
		await expectSteps(page, ['Home', 'Insights', 'Community']);
		expect(await walkUp(page)).toEqual([
			'/insights/community',
			`/players/${tamsin.code}/insights`,
			'/'
		]);
	});

	test("another player's pages show the whole trail and walk up to Players", async ({ page }) => {
		const profile = `/players/${kit.code}`;
		await page.goto(profile);
		await expectSteps(page, ['Players', kit.displayName]);
		await page.goto(`${profile}/insights/history`);
		await expectSteps(page, ['Players', kit.displayName, 'Insights', 'Rating history']);
		expect(await walkUp(page)).toEqual([
			`${profile}/insights/history`,
			`${profile}/insights`,
			profile,
			'/players'
		]);
		await page.goto(`${profile}/insights/partners`);
		await expectSteps(page, ['Players', kit.displayName, 'Insights', 'Partners']);
	});

	test("Compare goes to the player's profile, then Players", async ({ page }) => {
		const profile = `/players/${kit.code}`;
		await page.goto(`${profile}/compare`);
		await expectSteps(page, ['Players', kit.displayName, 'Compare']);
		expect(await walkUp(page)).toEqual([`${profile}/compare`, profile, '/players']);
	});

	test('a player opened from a match, then Insights, does not loop', async ({ page }) => {
		await page.goto('/matches');
		await page.getByTestId('match-row').first().click();
		await expect(page).toHaveURL(/\/matches\/M-/);
		// Any player but you, since your own Insights page goes to Home.
		await page
			.locator('#main')
			.getByRole('table')
			.locator(`a:not([href="/players/${tamsin.code}"])`)
			.first()
			.click();
		await expect(page).toHaveURL(/\/players\/P-/);
		await page.getByRole('link', { name: 'Insights' }).click();
		await expect(page).toHaveURL(/\/insights$/);
		const path = new URL(page.url()).pathname;
		const profile = path.replace(/\/insights$/, '');
		expect(await walkUp(page)).toEqual([path, profile, '/players']);
	});

	test('your matches start at Home, and /matches opens them', async ({ page }) => {
		await page.goto('/matches?show=needs-you');
		await expect(page).toHaveURL(`${mine}?show=needs-you`);
		await expectSteps(page, ['Home', 'Matches']);
		await expect(page).toHaveTitle('Matches, Needs you, page 1 of 1 · OPEN Pickleball');
		// The walk starts from the list's plain address.
		await page.goto(mine);
		expect(await walkUp(page)).toEqual([mine, '/']);
	});

	test("another player's matches and your own preview go to the profile", async ({ page }) => {
		await page.goto(`/players/${kit.code}/matches`);
		await expect(page).toHaveURL(`/players/${kit.code}`);
		await page.goto(`${mine}?preview=1`);
		await expect(page).toHaveURL(`/players/${tamsin.code}?preview=1`);
	});

	test('a match goes up to Matches, then Home, and its last step is the tab title', async ({
		page
	}) => {
		await page.goto('/matches');
		await expect(trail(page).getByRole('link', { name: 'Home' })).toBeVisible();
		await page.getByTestId('match-row').first().click();
		await expect(page).toHaveURL(/\/matches\/M-/);
		const match = new URL(page.url()).pathname;
		const all = await steps(page);
		expect(all.slice(0, 2)).toEqual(['Home', 'Matches']);
		await expect(page).toHaveTitle(`${all[2]} · OPEN Pickleball`);
		expect(await walkUp(page)).toEqual([match, mine, '/']);
	});

	test("a match's correct page goes up to the match, Matches, then Home", async ({ page }) => {
		// A pending match waiting on Tamsin, which she may correct.
		const match = '/matches/M-7QK2-H9WD-3NFK';
		await page.goto(match);
		await page.getByRole('link', { name: 'Correct the score' }).click();
		await expect(page).toHaveURL(`${match}/correct`);
		await expect(page.getByRole('heading', { level: 1, name: 'Correct the score' })).toBeVisible();
		await expectSteps(page, ['Home', 'Matches', 'Match', 'Correct the score']);
		expect(await walkUp(page)).toEqual([`${match}/correct`, match, mine, '/']);
	});

	for (const [path, title] of [
		['/profile/details', 'Profile details'],
		['/profile/security', 'Password and security'],
		['/profile/passkeys', 'Passkeys'],
		['/profile/privacy', 'Profile visibility'],
		['/profile/connected-apps', 'Connected apps']
	]) {
		test(`${title} goes to Settings`, async ({ page }) => {
			await page.goto(path);
			await expectSteps(page, ['Settings', title]);
			expect(await walkUp(page)).toEqual([path, '/settings']);
		});
	}

	test('How community stats work goes to Profile visibility, then Settings', async ({ page }) => {
		await page.goto('/community-stats');
		await expectSteps(page, ['Settings', 'Profile visibility', 'How community stats work']);
		expect(await walkUp(page)).toEqual(['/community-stats', '/profile/privacy', '/settings']);
	});

	test("an organizer's platforms go to Organize", async ({ page }) => {
		await signOut(page);
		await signIn(page, ORGANIZER_EMAIL, MOCK_PASSWORD);
		const platforms = `/organizer/platforms/${LARKSPUR}`;
		await page.goto(platforms);
		await expectSteps(page, ['Organize', 'Platforms']);
		expect(await walkUp(page)).toEqual([platforms, '/organizer']);
	});

	test("an organizer's members go to Organize", async ({ page }) => {
		await signOut(page);
		await signIn(page, KEEPER_EMAIL, MOCK_PASSWORD);
		const members = `/organizer/members/${MALLOWFEN}`;
		await page.goto(members);
		await expectSteps(page, ['Organize', 'Members']);
		expect(await walkUp(page)).toEqual([members, '/organizer']);
	});

	test('an upload goes to its Event, then to Organize', async ({ page }) => {
		await signOut(page);
		await page.clock.setFixedTime(DURING);
		await signInWithCode(page, MANAGER_EMAIL, { open: false });
		await seedUpload(page, { matches: [{ code: uploadedMatch(1) }] });
		await page.goto(UPLOAD);
		await expectSteps(page, ['Organize', 'Event', 'Upload']);
		expect(await walkUp(page)).toEqual([UPLOAD, LEAGUE, '/organizer']);
	});

	test("a club's own page goes to Home", async ({ page }) => {
		await page.goto(`/clubs/${GRANTED_CLUB}`);
		await expectSteps(page, ['Home', 'Juniper Court Club']);
		expect(await walkUp(page)).toEqual([`/clubs/${GRANTED_CLUB}`, '/']);
	});

	test("a club's admin pages go to the club, then to Organize", async ({ page }) => {
		await signOut(page);
		await signInWithCode(page, WARDEN_EMAIL);
		const club = `/clubs/${GRANTED_CLUB}`;
		for (const [path, title] of [
			[`${club}/admins`, 'Admins'],
			[`${club}/organizers`, 'Organizers']
		]) {
			await page.goto(path);
			await expectSteps(page, ['Organize', 'Club', title]);
			expect(await walkUp(page)).toEqual([path, `${club}/manage`, '/organizer']);
		}
	});

	test('a wrapped trail never starts a line with a separator', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 700 });
		await page.goto(`/players/${kit.code}/insights/history`);
		await named(page);
		// Narrow it further so even a short name wraps, then check every step.
		await trail(page).evaluate((nav) => (nav.style.maxWidth = '150px'));
		const bad = await trail(page).evaluate((nav) =>
			[...nav.querySelectorAll('[data-separator]')].flatMap((chevron, index) => {
				// The chevron sits right after the last line of the text it follows.
				const link = chevron.closest('a');
				if (!link) return [];
				const rects = link.getClientRects();
				const text = rects[rects.length - 1];
				const sep = chevron.getBoundingClientRect();
				const sameLine = Math.abs(sep.top + sep.height / 2 - (text.top + text.height / 2)) < 14;
				// Text comes before it on the same line: the line does not start at the chevron.
				const close = sep.left - text.left > 8;
				return sameLine && close ? [] : [index];
			})
		);
		expect(bad).toEqual([]);
		// A step that fits on a line has one line box: "Rating history" never splits.
		const rating = await trail(page).evaluate((nav) => {
			const page = nav.querySelector('[aria-current="page"]')!;
			return Math.round(page.getBoundingClientRect().height);
		});
		expect(rating).toBeLessThanOrEqual(42);
		// The check ran on real chevrons.
		await expect(trail(page).locator('[data-separator]')).toHaveCount(3);
		// And the steps still wrap: more than one line of items.
		const lines = await trail(page).evaluate(
			(nav) =>
				new Set(
					[...nav.querySelectorAll('li')].map((li) => Math.round(li.getBoundingClientRect().top))
				).size
		);
		expect(lines).toBeGreaterThan(1);
	});

	test('a long trail stays whole and inside a 320px phone', async ({ page }) => {
		await page.setViewportSize({ width: 320, height: 700 });
		await page.goto(`/players/${kit.code}/insights/history`);
		expect(await steps(page)).toHaveLength(4);
		const box = await trail(page).boundingBox();
		expect(box!.x + box!.width).toBeLessThanOrEqual(320);
		const scroll = await page.evaluate(
			() => document.documentElement.scrollWidth <= document.documentElement.clientWidth
		);
		expect(scroll).toBe(true);
	});
});
