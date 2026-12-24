import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';

// "Milestones" (frontend#919) on your own Insights, and its share cards. Runs against
// PUBLIC_API_MOCK=all, signed in as the made-up player Tamsin Vale, an adult, whose mock matches
// reach five milestones. The way to the season recap needs a clock near those matches, which are
// all in 2026.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const INSIGHTS = `/players/${tamsin.code}/insights`;

const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });
const section = (page: Page) => region(page, 'Milestones');
const rows = (page: Page) =>
	section(page).getByRole('group', { name: 'Latest' }).getByRole('listitem');
const next = (page: Page) => section(page).getByRole('group', { name: 'Next' });
const share = (page: Page) =>
	section(page).getByRole('button', { name: /^Share your milestone: / });
const showAll = (page: Page) => section(page).getByRole('button', { name: 'Show all milestones' });

/** Each request for the milestones, from now on. */
function milestoneReads(page: Page): string[] {
	const reads: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		if (pathname.endsWith('/me/insights/milestones')) reads.push(pathname + search);
	});
	return reads;
}

/** The first `times` reads of the milestones, from the next page load on, get this status. */
async function failReads(page: Page, status: number, times = Infinity) {
	await page.addInitScript(
		([status, times]) => {
			const real = window.fetch;
			let left = times ?? Infinity;
			window.fetch = async (input, init) => {
				const url = input instanceof Request ? input.url : String(input);
				if (!url.endsWith('/me/insights/milestones') || left-- <= 0) return real(input, init);
				return Response.json({ code: 'failed', message: 'Failed.', errors: [] }, { status });
			};
		},
		[status, Number.isFinite(times) ? times : null] as const
	);
}

test.beforeEach(async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

test('lists the latest after When you play, and a format pick asks for nothing more', async ({
	page
}) => {
	const reads = milestoneReads(page);
	await page.goto(INSIGHTS);
	const latest = [
		/^\s*5 different partners\s+20 Oct 2026\s*$/,
		/^\s*10 matches\s+13 Oct 2026\s*$/,
		/^\s*5 wins in a row\s+1 Oct 2026\s*$/
	];
	await expect(rows(page)).toHaveText(latest);
	await expect(next(page)).toContainText('10 different opponents');
	await expect(next(page)).toContainText('7 so far, 3 to go.');
	await expect(region(page, 'Season recap')).toBeVisible();
	await expect(region(page, 'Opponents you meet most')).toBeVisible();
	const titles = (await page.locator('#main section h2').allTextContents()).map((t) => t.trim());
	expect(titles.slice(-5)).toEqual([
		'When you play',
		'Milestones',
		'Opponents you meet most',
		'Season recap',
		'Community'
	]);
	await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
	await expect(page.getByTestId('rating-chart')).toHaveAttribute('data-format', 'singles');
	await expect(rows(page)).toHaveText(latest);
	expect(reads).toEqual(['/api/v1/me/insights/milestones']);
});

test('Show all milestones and the share buttons work by keyboard', async ({ page }) => {
	await page.goto(INSIGHTS);
	await showAll(page).focus();
	await page.keyboard.press('Enter');
	await expect(rows(page)).toHaveCount(5);
	await expect(rows(page).nth(3).locator(':focus')).toContainText('3 wins in a row');
	await page.keyboard.press('Tab');
	const button = section(page).getByRole('button', {
		name: 'Share your milestone: 3 wins in a row'
	});
	await expect(button).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(
		page.getByRole('dialog', { name: 'Share your milestone: 3 wins in a row' })
	).toBeVisible();
	await page.keyboard.press('Escape');
	await expect(page.getByRole('dialog')).toHaveCount(0);
	await expect(button).toBeFocused();
});

test('a milestone whose match was voided is gone or moved, with no alert', async ({ page }) => {
	await page.goto(INSIGHTS);
	await expect(rows(page).first()).toContainText('5 different partners');
	// Three wins of her best run, which reached 5 wins in a row.
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			for (const match of state.matches) {
				if (['2026-10-01', '2026-10-05', '2026-10-07'].includes(match.playedOn)) {
					match.status = 'voided';
				}
			}
		})
	);
	await page.goto(INSIGHTS);
	// The 10th match is a later one now, and 5 wins in a row and the 5th partner are gone.
	await expect(rows(page)).toHaveText([
		/^\s*10 matches\s+20 Oct 2026\s*$/,
		/^\s*3 wins in a row\s+26 Sept 2026\s*$/,
		/^\s*1 match\s+17 Sept 2026\s*$/
	]);
	await expect(section(page).getByRole('alert')).toHaveCount(0);
	await expectTheRest(page);
});

for (const [who, path] of [
	['the preview of your own Insights', `${INSIGHTS}?preview=1`],
	["another player's Insights", `/players/${oren.code}/insights`]
]) {
	// The backend would answer with the viewer's own milestones, so the page must not ask.
	test(`is not in ${who}, which does not ask for it`, async ({ page }) => {
		const reads = milestoneReads(page);
		await page.goto(path);
		await expect(page.getByTestId('player-rating-history')).toBeVisible();
		await expect(region(page, 'Stats')).toBeVisible();
		await expect(section(page)).toHaveCount(0);
		await expect(page.getByRole('button', { name: /^Share your/ })).toHaveCount(0);
		expect(reads).toEqual([]);
	});
}

/** The sections around it, which load on their own. */
async function expectTheRest(page: Page) {
	for (const name of [
		'Stats',
		'How you play',
		'When you play',
		'Opponents you meet most',
		'Season recap',
		'Community'
	]) {
		await expect(region(page, name)).toBeVisible();
	}
}

test('a 404 leaves the section out and the rest as it was', async ({ page }) => {
	await failReads(page, 404);
	await page.goto(INSIGHTS);
	await expectTheRest(page);
	await expect(section(page)).toHaveCount(0);
	await expect(page.getByRole('main')).not.toContainText(/milestone/i);
});

test('a failure leaves the rest as it was, and Try again loads the list', async ({ page }) => {
	await failReads(page, 500, 1);
	await page.goto(INSIGHTS);
	await expect(section(page)).toContainText("Your milestones didn't load.");
	await expectTheRest(page);
	await section(page).getByRole('button', { name: 'Try again' }).press('Enter');
	await expect(rows(page)).toHaveCount(3);
	await expect(section(page)).toBeFocused();
});

test('says what unlocks the first one with no match that counts', async ({ page }) => {
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			for (const match of state.matches) match.status = 'voided';
		})
	);
	await page.goto(INSIGHTS);
	await expect(section(page)).toContainText('No milestones yet.');
	await expect(section(page)).toContainText('Your first one shows here after 1 match that counts.');
	await expect(share(page)).toHaveCount(0);
});

test('has no share button for a player under 18', async ({ page }) => {
	await page.evaluate(
		(code) =>
			window.__openMock!.edit((state) => {
				state.players.find((p) => p.code === code)!.birthYear = 2011;
			}),
		tamsin.code
	);
	await page.goto(INSIGHTS);
	await expect(rows(page)).toHaveCount(3);
	await expect(share(page)).toHaveCount(0);
});

const TITLE = 'Share your milestone: 5 different partners';
const FILE = 'open-milestone-partners-5.png';

/** A share menu that keeps what it was given, or none, as in most desktop browsers. */
async function shareMenu(page: Page, there: boolean) {
	await page.addInitScript((on) => {
		const w = window as unknown as { __shared: unknown[] };
		w.__shared = [];
		const set = (name: string, value: unknown) =>
			Object.defineProperty(navigator, name, { configurable: true, value: on ? value : undefined });
		set('canShare', () => true);
		set('share', async ({ files = [], ...rest }: ShareData) => {
			w.__shared.push({ files: files.map((f) => f.name), ...rest });
		});
	}, there);
}

test('saves a card as a PNG', async ({ page }) => {
	await shareMenu(page, false);
	await page.goto(INSIGHTS);
	await section(page).getByRole('button', { name: TITLE }).click();
	const dialog = page.getByRole('dialog', { name: TITLE, exact: true });
	await expect(dialog.getByTestId('share-card')).toHaveAccessibleName(
		'Milestone. 5 different partners. openpb.org'
	);
	const downloading = page.waitForEvent('download');
	await dialog.getByRole('button', { name: 'Save picture' }).click();
	const download = await downloading;
	expect(download.suggestedFilename()).toBe(FILE);
	const bytes = await readFile((await download.path())!);
	expect(bytes.subarray(1, 4).toString()).toBe('PNG');
	expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual([1080, 1350]);
});

test('shares a card only on Share, with the link and no name or code', async ({ page }) => {
	await shareMenu(page, true);
	await page.goto(INSIGHTS);
	const shared = () => page.evaluate(() => (window as unknown as { __shared: unknown[] }).__shared);
	await expect(share(page).first()).toBeVisible();
	const sent: string[] = [];
	page.on('request', (request) => {
		if (request.method() !== 'GET') sent.push(`${request.method()} ${request.url()}`);
	});
	await section(page).getByRole('button', { name: TITLE }).click();
	const dialog = page.getByRole('dialog', { name: TITLE, exact: true });
	await expect(dialog.getByRole('switch', { name: 'Show my name' })).not.toBeChecked();
	await expect(dialog.getByRole('button', { name: 'Save picture' })).toBeEnabled();
	expect(await shared()).toEqual([]);
	await dialog.getByRole('button', { name: 'Share', exact: true }).click();
	await expect.poll(shared).toEqual([
		{
			files: [FILE],
			text: 'I reached a milestone on OPEN: 5 different partners.',
			url: 'https://openpb.org'
		}
	]);
	expect(sent).toEqual([]);
});

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`fits and passes axe, the dialog too (${colorScheme}, ${width}px)`, async ({ page }) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await page.goto(INSIGHTS);
			await showAll(page).click();
			await expect(rows(page)).toHaveCount(5);
			await expect(region(page, 'Opponents you meet most')).toBeVisible();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
			await share(page).first().click();
			await expect(page.getByRole('dialog', { name: TITLE, exact: true })).toBeVisible();
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}
