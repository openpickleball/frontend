import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn } from './helpers';

// "Opponents you meet most" (frontend#917) on your own Insights. Runs against PUBLIC_API_MOCK=all,
// signed in as the made-up player Tamsin Vale, whose mock matches have six opponents to list. The
// way to the season recap needs a clock near those matches, which are all in 2026.

const [tamsin, oren, kit] = ['tamsin', 'oren', 'kit'].map((key) =>
	PLAYERS.find((p) => p.key === key)!
);
const INSIGHTS = `/players/${tamsin.code}/insights`;

const section = (page: Page) =>
	page.getByRole('region', { name: 'Opponents you meet most', exact: true });
const rows = (page: Page) => section(page).getByRole('listitem');
const row = (page: Page, name: string) => section(page).getByRole('link', { name });
const region = (page: Page, name: string) => page.getByRole('region', { name, exact: true });

/** Each request for the opponents, from now on. */
function opponentReads(page: Page): string[] {
	const reads: string[] = [];
	page.on('request', (request) => {
		const { pathname, search } = new URL(request.url());
		if (pathname.endsWith('/me/insights/opponents')) reads.push(pathname + search);
	});
	return reads;
}

/** The first `times` reads of the opponents, from the next page load on, get this status. */
async function failReads(page: Page, status: number, times = Infinity) {
	await page.addInitScript(
		([status, times]) => {
			const real = window.fetch;
			let left = times ?? Infinity;
			window.fetch = async (input, init) => {
				const url = input instanceof Request ? input.url : String(input);
				if (!url.endsWith('/me/insights/opponents') || left-- <= 0) return real(input, init);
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

test('lists your opponents after Milestones, and a format pick asks for nothing more', async ({
	page
}) => {
	const reads = opponentReads(page);
	await page.goto(INSIGHTS);
	await expect(rows(page)).toHaveCount(5);
	await expect(rows(page).first()).toContainText('Idris Coldwell');
	await expect(rows(page).first()).toContainText(
		'5 in Doubles, 2 in Singles. Last met 8 Nov 2026.'
	);
	await expect(rows(page).first().getByTestId('record-line')).toHaveText(
		/^\s*Played\s+7\s+Won\s+5\s+Lost\s+2\s*$/
	);
	await expect(region(page, 'Season recap')).toBeVisible();
	const titles = (await page.locator('#main section h2').allTextContents()).map((t) => t.trim());
	expect(titles.slice(-5)).toEqual([
		'When you play',
		'Milestones',
		'Opponents you meet most',
		'Season recap',
		'Community'
	]);
	await page.getByTestId('format-picker').getByRole('radio', { name: 'Singles' }).click();
	await expect(row(page, 'Kit Ashdown')).toHaveAttribute('href', /\?format=singles$/);
	await expect(rows(page)).toHaveCount(5);
	expect(reads).toEqual(['/api/v1/me/insights/opponents']);
});

for (const [format, note, played] of [
	['doubles', '3 in Doubles', '3'],
	['singles', '1 in Singles', '1']
]) {
	test(`a row opens Compare in ${format}, with the numbers the row says`, async ({ page }) => {
		const query = format === 'singles' ? '?format=singles' : '';
		await page.goto(`${INSIGHTS}${query}`);
		await expect(row(page, 'Kit Ashdown')).toContainText(note);
		await row(page, 'Kit Ashdown').click();
		await expect(page).toHaveURL(`/players/${kit.code}/compare${query}`);
		await expect(page.getByRole('heading', { level: 1, name: 'Kit Ashdown' })).toBeVisible();
		const against = page.getByRole('group', { name: 'You against Kit Ashdown' });
		await expect(against.getByRole('definition')).toHaveText([played, '0', played]);
	});
}

test('Show all opponents and the rows work by keyboard', async ({ page }) => {
	await page.goto(INSIGHTS);
	await section(page).getByRole('button', { name: 'Show all opponents' }).focus();
	await page.keyboard.press('Enter');
	await expect(rows(page)).toHaveCount(6);
	await expect(row(page, 'Nell Brightwater')).toBeFocused();
	await page.keyboard.press('Shift+Tab');
	await expect(row(page, 'Oren Quill')).toBeFocused();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(`/players/${oren.code}/compare`);
});

for (const [who, path] of [
	['the preview of your own Insights', `${INSIGHTS}?preview=1`],
	["another player's Insights", `/players/${oren.code}/insights`]
]) {
	// The backend would answer with the viewer's own opponents, so the page must not ask.
	test(`is not in ${who}, which does not ask for it`, async ({ page }) => {
		const reads = opponentReads(page);
		await page.goto(path);
		await expect(page.getByTestId('player-rating-history')).toBeVisible();
		await expect(region(page, 'Stats')).toBeVisible();
		await expect(section(page)).toHaveCount(0);
		expect(reads).toEqual([]);
	});
}

/** The sections around it, which load on their own. */
async function expectTheRest(page: Page) {
	for (const name of ['Stats', 'How you play', 'When you play', 'Season recap', 'Community']) {
		await expect(region(page, name)).toBeVisible();
	}
}

test('a 404 leaves the section out and the rest as it was', async ({ page }) => {
	await failReads(page, 404);
	await page.goto(INSIGHTS);
	await expectTheRest(page);
	await expect(section(page)).toHaveCount(0);
	await expect(page.getByRole('main')).not.toContainText('Your opponents');
});

test('a failure leaves the rest as it was, and Try again loads the list', async ({ page }) => {
	await failReads(page, 500, 1);
	await page.goto(INSIGHTS);
	await expect(section(page)).toContainText("Your opponents didn't load.");
	await expectTheRest(page);
	await section(page).getByRole('button', { name: 'Try again' }).press('Enter');
	await expect(rows(page)).toHaveCount(5);
	await expect(section(page)).toBeFocused();
});

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`fits and passes axe (${colorScheme}, ${width}px)`, async ({ page }) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			// The merged item too: Rosa's account is turned off.
			await page.evaluate(
				(email) =>
					window.__openMock!.edit((state) => {
						state.accounts.find((account) => account.email === email)!.active = false;
					}),
				PLAYERS.find((p) => p.key === 'rosa')!.accountEmail!
			);
			await page.goto(INSIGHTS);
			await section(page).getByRole('button', { name: 'Show all opponents' }).click();
			await expect(rows(page).last()).toContainText(
				'Opponents whose accounts are no longer active, counted together.'
			);
			await expect(rows(page).last().getByRole('link')).toHaveCount(0);
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { settle: 'finite' });
		});
	}
}
