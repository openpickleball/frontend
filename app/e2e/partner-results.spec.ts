import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';
import { codeOf, seedPartners } from './partner-matches';

// Your results with each partner against what the ratings predicted (frontend#800), on your own
// Partners page. Runs against PUBLIC_API_MOCK=all, signed in as the made-up player Tamsin Vale.

const partnersOf = (key: string) => `/players/${codeOf(key)}/insights/partners`;
const MINE = partnersOf('tamsin');

const section = (page: Page) => page.getByRole('region', { name: 'Partners', exact: true });
const list = (page: Page, name: string) =>
	section(page).getByRole('list', { name, exact: true }).getByRole('listitem');
const label = (page: Page) => section(page).getByRole('button', { name: /^Pilot rating/ });
const note = (page: Page) => section(page).getByText(/^This compares the points your team won/);
const showAll = (page: Page) => section(page).getByRole('button', { name: 'Show all partners' });

test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

test('puts the best results first and the rest in the order sent', async ({ page }) => {
	await seedPartners(page);
	await page.goto(MINE);
	await expect(list(page, 'Best results together')).toHaveText([
		/Idris Coldwell\s*4\.8 more points in every 100 than predicted, over 6 matches\s*Played 6/,
		/Kit Ashdown\s*3\.2 more points in every 100 than predicted, over 5 matches\s*Played 5/,
		/Oren Quill\s*1\.2 more points in every 100 than predicted, over 8 matches\s*Played 8/
	]);
	const first = [
		/Bea Marlowe\s*3\.1 fewer points in every 100 than predicted, over 7 matches\s*Played 7/,
		/Rosa Fenwick\s*0\.9 more points in every 100 than predicted, over 5 matches/,
		/Nell Brightwater\s*About as many points as predicted, over 5 matches/,
		/Maximilienne Quill\w+\s*12\.0 fewer points in every 100 than predicted, over 5 matches/,
		/Isolde Fernhollow\s*3 more matches to compare your results\s*Played 2/
	];
	await expect(list(page, 'Your other partners')).toHaveText(first);
	await expect(note(page)).toBeVisible();
	await expect(label(page)).toHaveCount(1);

	await showAll(page).focus();
	await page.keyboard.press('Enter');
	await expect(list(page, 'Your other partners')).toHaveText([
		...first,
		/Corin Ashby\s*4 more matches to compare your results\s*Played 1/,
		/Inactive player\s*Played 1\s*Won 1\s*Lost 0/
	]);
	await expect(section(page).getByRole('link', { name: /^Corin Ashby/ })).toBeFocused();
	await expect(showAll(page)).toHaveCount(0);
});

test('says how many more matches it takes, in one list with no label', async ({ page }) => {
	await page.goto(MINE);
	const rows = list(page, 'Partners of Tamsin Vale');
	await expect(rows).toHaveCount(5);
	await expect(rows.getByText(/^[345] more matches to compare your results$/)).toHaveCount(5);
	await expect(note(page)).toBeVisible();
	await expect(section(page).getByRole('heading')).toHaveCount(0);
	await expect(label(page)).toHaveCount(0);
});

for (const [who, path, name] of [
	['the preview of your own page', `${MINE}?preview=1`, 'Tamsin Vale'],
	["another player's page", partnersOf('oren'), 'Oren Quill']
]) {
	test(`shows only the records on ${who}`, async ({ page }) => {
		await seedPartners(page);
		await page.goto(path);
		await expect(list(page, `Partners of ${name}`).first()).toBeVisible();
		await expect(section(page).getByRole('heading')).toHaveCount(0);
		await expect(label(page)).toHaveCount(0);
		await expect(section(page)).not.toContainText(/predicted|to compare|together/);
	});
}

/**
 * Holds the reads that match `hold` until `release`, and keeps each frame that shows a comparison
 * beside the preview's note. The address is no sign: it changes a frame before the page does. From
 * the next page load on.
 */
async function watchPreview(page: Page, hold: string) {
	await page.addInitScript((hold) => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const url = new URL(input instanceof Request ? input.url : String(input), location.href);
			if (new RegExp(hold).test(url.pathname + url.search)) {
				await new Promise((resolve) => addEventListener('e2e-release', resolve, { once: true }));
			}
			return real(input, init);
		};
		const frames: string[] = [];
		Object.assign(window, { e2eFrames: frames });
		const look = () => {
			const shown = document.querySelector('[data-testid="partner-records"]')?.textContent ?? '';
			const preview = document.querySelector('[data-testid="own-profile-note"]');
			if (preview && /predicted|to compare|together/.test(shown)) {
				frames.push(shown);
			}
			requestAnimationFrame(look);
		};
		look();
	}, hold);
}
const release = (page: Page) => page.evaluate(() => dispatchEvent(new Event('e2e-release')));

/** Follows a link to the preview inside the app, with no page load. */
const openPreview = (page: Page) =>
	page.evaluate((href) => {
		const link = Object.assign(document.createElement('a'), { href });
		document.querySelector('main')!.append(link);
		link.click();
		link.remove();
	}, `${MINE}?preview=1`);

for (const [what, hold] of [
	['the new read is out', 'stats/partners\\?view_as='],
	['the read of your player is out', '/me/player$']
]) {
	test(`never shows the comparison in the preview, also while ${what}`, async ({ page }) => {
		await seedPartners(page);
		await watchPreview(page, hold);
		await page.goto(MINE);
		const best = list(page, 'Best results together');
		const plain = list(page, 'Partners of Tamsin Vale');
		await expect(best).toHaveCount(3);

		await openPreview(page);
		await expect(page).toHaveURL(`${MINE}?preview=1`);
		await expect(section(page)).toHaveCount(0);
		// Back while it waits: your own list again. Forward: the preview, which waits again.
		await page.goBack();
		await expect(best).toHaveCount(3);
		await page.goForward();
		await expect(section(page)).toHaveCount(0);
		await release(page);
		await expect(plain).toHaveCount(5);

		await page.goBack();
		await expect(best).toHaveCount(3);
		await page.goForward();
		if (hold.includes('view_as')) await expect(section(page)).toHaveCount(0);
		await release(page);
		await expect(plain).toHaveCount(5);
		await expect(section(page)).not.toContainText(/predicted|to compare|together/);
		const frames = await page.evaluate(
			() => (window as unknown as { e2eFrames: string[] }).e2eFrames
		);
		expect(frames).toEqual([]);
	});
}

for (const colorScheme of ['light', 'dark'] as const) {
	for (const [width, large] of [
		[320, false],
		[375, false],
		[1280, false],
		[320, true]
	] as const) {
		const size = `${width}px${large ? ' at 200% text' : ''}`;
		test(`opens the label by keyboard, fits and passes axe (${colorScheme}, ${size})`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await seedPartners(page);
			await page.goto(MINE);
			await expect(list(page, 'Best results together')).toHaveCount(3);
			if (large) {
				await page.evaluate(() => (document.documentElement.style.fontSize = '200%'));
			}
			await showAll(page).press('Enter');
			await expect(list(page, 'Your other partners')).toHaveCount(7);
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
			await label(page).press('Enter');
			await expect(page.getByRole('dialog', { name: /^Pilot rating/ })).toContainText(
				'Your pilot rating is calculated from your match results.'
			);
			await page.keyboard.press('Escape');
			await expect(label(page)).toBeFocused();
		});
	}
}
