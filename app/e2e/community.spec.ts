import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import {
	expectNavCurrent,
	expectNoAxeViolations,
	signIn,
	skipPasskeyStep,
	submitSignIn,
	tabTo
} from './helpers';

// The Community page (frontend#794). Runs against PUBLIC_API_MOCK=all, signed in as the made-up
// player Tamsin Vale.

const byKey = (key: string) => PLAYERS.find((p) => p.key === key)!;
const mine = `/players/${byKey('tamsin').code}/insights`;
const COMMUNITY = '/insights/community';

test('a signed-out visitor signs in first and comes back', async ({ page }) => {
	await page.goto(COMMUNITY);
	await expect(page).toHaveURL(/\/account\/login\?next=/);
	await submitSignIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await skipPasskeyStep(page);
	await expect(page).toHaveURL(COMMUNITY);
	await expect(page.getByRole('heading', { level: 1, name: 'Community' })).toBeVisible();
});

test.describe('signed in', () => {
	test.beforeEach(({ page }) => signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD));

	test('is the last section of your own Insights, and the format pick comes back with you', async ({
		page
	}) => {
		await page.goto(`${mine}?format=singles`);
		const link = page.getByRole('link', { name: 'Community page' });
		await expect(link).toBeVisible();
		await expect(page.getByRole('main').getByRole('heading', { level: 2 }).last()).toHaveText(
			'Community'
		);
		await link.click();
		await expect(page).toHaveURL(`${COMMUNITY}?format=singles`);
		await expect(page).toHaveTitle('Community · OPEN Pickleball');
		await expectNavCurrent(page, 'Home');
		await page
			.getByRole('navigation', { name: 'Breadcrumb' })
			.getByRole('link', { name: 'Insights' })
			.click();
		await expect(page).toHaveURL(`${mine}?format=singles`);
	});

	test("is not on another player's Insights, nor in the preview of yours", async ({ page }) => {
		for (const path of [`/players/${byKey('oren').code}/insights`, `${mine}?preview=1`]) {
			await page.goto(path);
			await expect(page.getByRole('heading', { name: 'Rating history' })).toBeVisible();
			await expect(page.getByRole('link', { name: 'Community page' })).toHaveCount(0);
		}
	});

	test('links to How community stats work, which links back', async ({ page }) => {
		await page.goto(COMMUNITY);
		await page.getByRole('link', { name: 'How community stats work' }).click();
		await expect(page).toHaveURL('/community-stats');
		await page.getByRole('link', { name: 'Community page' }).click();
		await expect(page).toHaveURL(COMMUNITY);
	});

	test('shows how ratings are spread, with your place in words, chart and table', async ({
		page
	}) => {
		await page.goto(COMMUNITY);
		const spread = page.getByRole('region', { name: 'How ratings are spread' });
		await expect(spread.getByTestId('chart-summary')).toHaveText(
			'The tallest bar in the doubles chart is 3.0 to 3.5, with 120 or more OPEN players.'
		);
		await expect(
			spread.getByText(
				'Your doubles rating is in the 3.0 to 3.5 range, which has 120 or more OPEN players. Only you see where you are on this chart.'
			)
		).toBeVisible();
		await expect(spread.getByText('You are here', { exact: true })).toBeVisible();
		await expect(spread.getByRole('button', { name: /^Pilot rating/ })).toHaveCount(1);
		await spread.locator('summary').click();
		await expect(
			spread.getByRole('row', { name: '3.0 to 3.5 (you are here) 120 or more' })
		).toBeVisible();
	});

	test('shows ratings by age and by gender, each with a summary, a chart and a table', async ({
		page
	}) => {
		await page.goto(COMMUNITY);
		const groups = page.getByRole('region', { name: 'Ratings by age and gender' });
		await expect(groups.getByTestId('chart-summary')).toHaveText([
			'The median doubles rating runs from 3.1 (60 and over) to 3.6 (30 to 39).',
			"The median doubles rating is 3.6 in the men's division and 3.3 in the women's division."
		]);
		await expect(groups.getByText('Players who hide their age are left out.')).toBeVisible();
		await expect(
			groups.getByText('Players who hide their gender division are left out.')
		).toBeVisible();
		await expect(
			groups.getByText("doesn't mean that age or gender causes it.", { exact: false })
		).toBeVisible();
		await expect(groups.getByRole('button', { name: /^Pilot rating/ })).toHaveCount(1);
		await groups.locator('summary').first().click();
		await expect(
			groups.getByRole('row', { name: '60 and over 20 to 49 3.1 2.7 to 3.5' })
		).toBeVisible();
		await page.getByTestId('format-picker').getByText('Singles').click();
		await expect(groups.getByText('Not enough players yet', { exact: false })).toHaveCount(2);
		await expect(groups.getByRole('button', { name: /^Pilot rating/ })).toHaveCount(0);
	});

	test('keeps the rest of the page when the API sends no chart by age or by gender', async ({
		page
	}) => {
		// The mock worker answers in the page, so take the charts out there.
		await page.addInitScript(() => {
			const real = window.fetch;
			window.fetch = async (input, init) => {
				const url = input instanceof Request ? input.url : String(input);
				const answer = await real(input, init);
				if (!url.endsWith('/insights/community')) return answer;
				const { charts } = (await answer.json()) as { charts: { chart: string }[] };
				return Response.json({
					charts: charts.filter(({ chart }) => !/^ratings_by_(age|division)$/.test(chart))
				});
			};
		});
		await page.goto(COMMUNITY);
		const groups = page.getByRole('region', { name: 'Ratings by age and gender' });
		await expect(groups.getByText("These charts aren't available right now.")).toBeVisible();
		await expect(groups.getByRole('group')).toHaveCount(0);
		await expect(page.getByTestId('chart-numbers')).toHaveCount(7);
		await expect(page.getByRole('button', { name: 'Try again' })).toHaveCount(0);
	});

	test('keeps the format pick in the address, over a reload and on the way back', async ({
		page
	}) => {
		await page.goto(COMMUNITY);
		const spread = page.getByRole('region', { name: 'How ratings are spread' });
		await expect(spread.getByTestId('rating-spread')).toBeVisible();
		await page.getByTestId('format-picker').getByText('Singles').click();
		await expect(page).toHaveURL(`${COMMUNITY}?format=singles`);
		const sparse = spread.getByText(
			"There aren't enough OPEN players with a settled singles rating for this chart yet."
		);
		await expect(sparse).toBeVisible();
		await expect(spread.getByText('30 or more so far.')).toBeVisible();
		await expect(spread.getByText("You don't have a singles rating yet.")).toBeVisible();
		await expect(spread.getByRole('button', { name: /^Pilot rating/ })).toHaveCount(0);
		await page.reload();
		await expect(sparse).toBeVisible();
		await expect(
			page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Insights' })
		).toHaveAttribute('href', `${mine}?format=singles`);
		await page.getByTestId('format-picker').getByText('Doubles').click();
		await expect(page).toHaveURL(COMMUNITY);
		await expect(spread.getByTestId('rating-spread')).toBeVisible();
	});

	test("shows OPEN's own predictions right after the published test, apart from it", async ({
		page
	}) => {
		await page.goto(COMMUNITY);
		const live = page.getByRole('region', { name: "Predictions in OPEN's matches" });
		await expect(live.getByTestId('chart-summary')).toHaveText([
			'Teams won more often than predicted in 4 of 8 groups, less often in 3, and as often as predicted in 1.',
			'The underdog won 18% of matches when its chance was 10% to 20%, and 46% when it was 40% to 50%.'
		]);
		for (const count of [460, 450]) {
			await expect(
				live.getByText(`Based on ${count} or more matches, as of 7 Dec 2026. Rating engine 1.0.0.`)
			).toBeVisible();
		}
		await expect(live.getByRole('button', { name: /^Pilot results/ })).toHaveCount(1);
		await live.locator('summary').first().click();
		await expect(
			live.getByRole('row', { name: '0% to 10% Not shown Not shown Fewer than 20', exact: true })
		).toBeVisible();
		const titles = await page
			.getByRole('main')
			.getByRole('heading', { level: 2 })
			.allTextContents();
		const at = titles.indexOf('How our predictions turned out');
		expect(titles[at + 1]).toBe("Predictions in OPEN's matches");
	});

	test('shows the matches played in OPEN, in the words of the API', async ({ page }) => {
		await page.goto(COMMUNITY);
		const matches = page.getByRole('region', { name: 'Matches in OPEN' });
		await expect(matches.getByTestId('chart-summary')).toHaveText([
			'The busiest of these 12 months was October 2026, with 120 or more matches.',
			'Saturday is the busiest day, with 130 or more matches.',
			'Most matches are doubles: 490 or more, against 90 or more in singles.'
		]);
		await expect(matches.getByText('Dec so far', { exact: true })).toBeVisible();
		await expect(matches.getByRole('button', { name: /^Pilot rating/ })).toHaveCount(0);
	});

	// Which read fails, how many tables are left, and how many Try again there are. The spread, the
	// charts by age and gender and the matches read the same address, each for itself, and so do the
	// published test and OPEN's own predictions.
	for (const [failing, path, left, retries] of [
		['the predictions', '/insights/predictions', 6, 2],
		['the community charts', '/insights/community', 3, 3],
		['your own ratings', `/players/${byKey('tamsin').code}/ratings`, 9, 1]
	] as const) {
		test(`a failure of ${failing} leaves the rest, and Try again brings it back`, async ({
			page
		}) => {
			// The mock worker answers in the page, so fail the read there.
			await page.addInitScript((path) => {
				const real = window.fetch;
				(window as unknown as { failStat: boolean }).failStat = true;
				window.fetch = (input, init) => {
					const url = input instanceof Request ? input.url : String(input);
					return url.includes(`/api/v1${path}`) &&
						(window as unknown as { failStat: boolean }).failStat
						? Promise.resolve(new Response('{}', { status: 500 }))
						: real(input, init);
				};
			}, path);
			await page.goto(COMMUNITY);
			const again = page.getByRole('button', { name: 'Try again' });
			await expect(again).toHaveCount(retries);
			await expect(page.getByTestId('chart-numbers')).toHaveCount(left);
			await expect(page.getByTestId('spread-marker')).toHaveCount(left === 6 ? 1 : 0);
			await page.evaluate(() => {
				(window as unknown as { failStat: boolean }).failStat = false;
			});
			for (let rest = retries; rest > 0; rest--) {
				await again.first().click();
				await expect(again).toHaveCount(rest - 1);
			}
			await expect(page.getByTestId('chart-numbers')).toHaveCount(9);
			await expect(page.getByTestId('spread-marker')).toHaveCount(1);
		});
	}

	for (const scheme of ['light', 'dark'] as const) {
		for (const width of [320, 375, 1280]) {
			test(`fits ${width}px with no sideways scroll or AA violation, the table open by keyboard (${scheme})`, async ({
				page
			}) => {
				await page.setViewportSize({ width, height: 800 });
				await page.emulateMedia({ colorScheme: scheme });
				await page.goto(COMMUNITY);
				const test = page.getByRole('region', { name: 'How our predictions turned out' });
				await expect(test.getByTestId('prediction-group')).toHaveCount(9);
				const live = page.getByRole('region', { name: "Predictions in OPEN's matches" });
				await expect(live.getByTestId('prediction-group')).toHaveCount(8);
				await expect(live.getByTestId('count-row')).toHaveCount(5);
				await expect(page.getByTestId('prediction-limits').getByRole('listitem')).toHaveCount(6);
				const matches = page.getByRole('region', { name: 'Matches in OPEN' });
				await expect(matches.getByTestId('count-row')).toHaveCount(21);
				await expect(page.getByTestId('spread-band')).toHaveCount(5);
				await expect(page.getByTestId('spread-marker')).toHaveCount(1);
				await expect(page.getByTestId('group-row')).toHaveCount(7);
				// Every table on the page: the ratings, the ratings by age and by gender, the
				// published test, the two of OPEN's own predictions, then the matches by month, day and
				// format.
				const tables = page.getByTestId('chart-numbers');
				await expect(tables).toHaveCount(9);
				// Those, and what each of OPEN's own two charts counts.
				const parts = page.getByRole('main').locator('details');
				await expect(parts).toHaveCount(11);
				for (const part of await parts.all()) {
					await tabTo(page, part.locator('summary'));
					await page.keyboard.press('Enter');
					await expect(part).toHaveAttribute('open');
				}
				await expect(tables.getByRole('table')).toHaveCount(9);
				await expect(live.getByText('Matches with even chances are left out.')).toBeVisible();
				const over = await page.evaluate(
					() => document.documentElement.scrollWidth - document.documentElement.clientWidth
				);
				expect(over).toBe(0);
				await expectNoAxeViolations(page);
			});
		}
	}
});
