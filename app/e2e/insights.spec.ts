import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { MOCK_PASSWORD, PLAYERS, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expectNoAxeViolations, expectNoSidewaysScroll, signIn, signOut } from './helpers';
import { COMEBACKS, DECIDING, seedThreeGameMatches } from './three-game-matches';

// Your own Insights page (frontend#477), reached from Home's "Insights" link, and
// the old /ratings/history address, which redirects to it. Runs against PUBLIC_API_MOCK=all,
// signed in as Tamsin Vale (player@example.com). Her made-up changes: Doubles has four live
// updates and two recounts, Mixed doubles two live updates and two recounts, Singles a removal and
// two live updates. The page offers Singles and Doubles only.

const tamsin = PLAYERS.find((p) => p.key === 'tamsin')!;
const oren = PLAYERS.find((p) => p.key === 'oren')!;
const PAGE = `/players/${tamsin.code}/insights`;

test.beforeEach(async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
});

const picker = (page: Page) => page.getByTestId('format-picker');
const stats = (page: Page) => page.getByRole('region', { name: 'Stats' }).getByRole('listitem');
const chart = (page: Page) => page.getByTestId('rating-chart');
const every = (page: Page) => page.getByTestId('every-change').getByRole('listitem');

test('Home links to Insights, which opens on Doubles, and back goes to Home', async ({ page }) => {
	const link = page.getByRole('link', { name: 'Insights' });
	await expect(link).toHaveAttribute('href', PAGE);
	await expect(page.getByTestId('format-picker')).toHaveCount(0);
	// The record is on Insights, not on the tile.
	await expect(page.getByTestId('ratings')).not.toContainText(/Played|Won|Lost/);
	await expect(page.getByRole('link', { name: 'All changes' })).toHaveCount(0);
	await link.click();
	await expect(page).toHaveURL(/\/insights$/);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
	await expect(stats(page)).toHaveAttribute('data-format', 'doubles');
	await expect(stats(page)).toContainText('Played');
	await expect(chart(page)).toHaveAttribute('data-format', 'doubles');

	// Home is current in the nav, and the back link goes Home.
	await expect(
		page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Home' })
	).toHaveAttribute('aria-current', 'page');
	const back = page.locator('#main').getByRole('link', { name: 'Home', exact: true });
	await expect(back).toHaveAttribute('href', '/');
	await back.click();
	await expect(page).toHaveURL(/\/$/);
	await expect(page.getByTestId('my-code')).toHaveText(tamsin.code);
});

test('the old Rating history address goes to your Insights page, keeping the format', async ({
	page
}) => {
	await page.goto('/ratings/history?format=singles');
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
	await expect(picker(page).getByRole('radio', { name: 'Singles' })).toBeChecked();
	await page.goto('/ratings/history');
	await expect(page).toHaveURL(PAGE);
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
});

test('opens on Doubles, and moves Stats and the chart with the keyboard, keeping the pick in the address', async ({
	page
}) => {
	await page.goto(PAGE);
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
	await expect(stats(page)).toHaveAttribute('data-format', 'doubles');
	await picker(page).getByRole('radio', { name: 'Doubles' }).focus();
	await page.keyboard.press('ArrowLeft');
	await expect(picker(page).getByRole('radio', { name: 'Singles' })).toBeChecked();
	await expect(stats(page)).toHaveAttribute('data-format', 'singles');
	await expect(chart(page)).toHaveAttribute('data-format', 'singles');
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
	await page.keyboard.press('ArrowRight');
	await expect(stats(page)).toHaveAttribute('data-format', 'doubles');
	await expect(chart(page)).toHaveAttribute('data-format', 'doubles');
	await expect(page).toHaveURL(PAGE);
});

test('the switcher is named Format for a screen reader, with no visible label (frontend#567)', async ({
	page
}) => {
	await page.goto(PAGE);
	const group = picker(page).getByRole('group', { name: 'Format' });
	await expect(group).toBeVisible();
	await expect(group.getByRole('radiogroup')).toBeVisible();
	const legend = picker(page).getByText('Format', { exact: true });
	await expect(legend).toHaveClass(/\bsr-only\b/);
	expect((await legend.boundingBox())?.height ?? 0).toBeLessThanOrEqual(1);
});

test('the chart colors each point by its change, with a key under it (frontend#567)', async ({
	page
}) => {
	const fills = () =>
		chart(page)
			.getByTestId('chart-point')
			.evaluateAll((points) =>
				points.map(
					(point) =>
						[...(point.querySelector('circle[r="4"]')?.classList ?? [])].find((name) =>
							name.startsWith('fill-')
						) ?? ''
				)
			);
	await page.goto(PAGE);
	await expect(chart(page)).toHaveAttribute('data-format', 'doubles');
	// Doubles, oldest first: a fall, two rises, a recount with no change, a rise, then a recount
	// at the same numbers.
	await expect
		.poll(fills)
		.toEqual([
			'fill-danger',
			'fill-success',
			'fill-success',
			'fill-secondary',
			'fill-success',
			'fill-secondary'
		]);
	// When you play has a key of its own (frontend#790).
	const key = page.getByTestId('player-rating-history').getByTestId('chart-key');
	await expect(key).toHaveAttribute('aria-hidden', 'true');
	await expect(key.locator('li')).toHaveText(['Rise', 'Fall']);
	// The key is not in the accessibility tree: each point's name says its change.
	const history = page.getByRole('region', { name: 'Rating history' });
	await expect(history.getByRole('group', { name: 'Doubles rating points' })).toBeVisible();
	expect(await history.ariaSnapshot()).not.toMatch(/Rise|Fall/);

	await picker(page).getByRole('radio', { name: 'Singles' }).check();
	await expect(chart(page)).toHaveAttribute('data-format', 'singles');
	// Singles, oldest first: a rise, then a fall. A recount then took the rating away.
	await expect.poll(fills).toEqual(['fill-success', 'fill-danger']);
	await expect(key.locator('li')).toHaveText(['Rise', 'Fall']);
});

// The reliability strip under the chart (frontend#791): the level the backend sent with each
// change, in the strip, the caption, each point's name and the tooltip, never the number.
for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`the chart shows the reliability level over time (${colorScheme}, ${width}px)`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await page.goto(PAGE);
			await expect(chart(page)).toHaveAttribute('data-format', 'doubles');
			const strip = chart(page).getByTestId('chart-strip');
			await expect(strip).toBeVisible();
			// Doubles, oldest first: three changes at Building, then three at Reliable.
			await expect(strip.getByTestId('chart-strip-run')).toHaveCount(2);
			await expect(strip.getByTestId('chart-strip-word')).toHaveText(['Building', 'Reliable']);
			await expect(chart(page).locator('figcaption')).toHaveText(
				'Doubles rating over time, 6 changes. Reliability: Building at first, then Reliable from 16 Nov 2026.'
			);

			// By keyboard: on a point, Home goes to the oldest and End to the newest.
			const points = chart(page).getByRole('link');
			await points.last().focus();
			await page.keyboard.press('Home');
			await expect(points.first()).toBeFocused();
			await expect(points.first()).toHaveAccessibleName(/, Reliability Building$/);
			const tip = chart(page).getByTestId('chart-tooltip');
			await expect(tip).toBeVisible();
			await expect(tip.locator('[data-slot="reliability-meter"]')).toHaveAttribute(
				'aria-label',
				'Reliability: Building'
			);
			await page.keyboard.press('End');
			await expect(points.last()).toHaveAccessibleName(/, Reliability Reliable$/);
			await expect(tip.locator('[data-slot="reliability-meter"]')).toHaveAttribute(
				'aria-label',
				'Reliability: Reliable'
			);

			// No number and none of the words the reliability copy never uses.
			const region = page.getByRole('region', { name: 'Rating history' });
			await expect(region).not.toContainText(/\b(54|56|59|62|66)\b|out of 100/);
			await expect(region).not.toContainText(/accura|trust|confiden/i);
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { include: '[data-testid="rating-chart"]' });
		});
	}
}

test('All changes ends each row with its reliability level', async ({ page }) => {
	await page.goto(`${PAGE}/history`);
	const rows = every(page);
	await expect(rows.first()).toBeVisible();
	await expect(rows.first().locator('[data-slot="reliability-meter"]')).toHaveAttribute(
		'aria-label',
		'Reliability: Reliable'
	);
	await expect(rows.last().locator('[data-slot="reliability-meter"]')).toHaveAttribute(
		'aria-label',
		'Reliability: Building'
	);
	await expectNoAxeViolations(page, { include: '[data-testid="every-change"]' });
});

test('the chart has no Chart or Table switch, then Stats, with All changes in its header', async ({
	page
}) => {
	await page.goto(PAGE);
	await expect(chart(page)).toBeVisible();
	await expect(page.getByRole('radio', { name: 'Table' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Other changes' })).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Partners' })).toHaveCount(0);
	const order = await page
		.locator('#main')
		.locator('[data-testid="player-rating-history"], [data-testid="format-stats"]')
		.evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-testid')));
	expect(order).toEqual(['player-rating-history', 'format-stats']);
	// The picker names the format, so Stats has no format heading.
	const statsRegion = page.getByRole('region', { name: 'Stats' });
	await expect(statsRegion.getByRole('heading', { level: 3 })).toHaveCount(0);
	const link = page.getByRole('link', { name: 'All changes' });
	await expect(link).toHaveAttribute('href', `${PAGE}/history`);
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(link).toHaveAttribute('href', `${PAGE}/history?format=singles`);
});

test('the old Ratings and stats address goes to Insights, keeping the format', async ({ page }) => {
	await page.goto(`/players/${tamsin.code}/ratings?format=singles`);
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
	await page.goto(`/players/${tamsin.code}/ratings`);
	await expect(page).toHaveURL(PAGE);
});

test('All changes lists each change in the picked format, with the change as sent', async ({
	page
}) => {
	await page.goto(PAGE);
	await page.getByRole('link', { name: 'All changes' }).click();
	await expect(page).toHaveURL(`${PAGE}/history`);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
	// Doubles: four live updates and two recounts, five to a page. The first page holds both
	// recounts, the newest change first.
	await expect(every(page)).toHaveCount(5);
	await expect(page.getByTestId('every-change').getByText('Recounted')).toHaveCount(2);
	await expect(page.getByTestId('history-delta').first()).toHaveText(/^[+−]\d\.\d\d$/);
	await expect(page.getByTestId('every-change')).toContainText(/Rating [+−]\d\.\d\d/);
	// Each row shows the change only: no rating after it and no reliability line.
	await expect(page.getByTestId('every-change')).not.toContainText(/Rating after|Reliability: \d/);
	await expect(page.getByRole('main')).not.toContainText(/OPEN rating|replay|engine/i);
	// A match update opens its match on your own page, and a recount does not link.
	await expect(page.getByTestId('history-match-link').first()).toHaveAttribute(
		'href',
		/\/matches\/M-/
	);
	await expect(every(page).filter({ hasText: 'Recounted' }).getByRole('link')).toHaveCount(0);
	// Singles: the rating a recount took away.
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(page).toHaveURL(`${PAGE}/history?format=singles`);
	await expect(every(page).filter({ hasText: 'Removed' })).toHaveCount(1);
	await expect(every(page).first().getByTestId('row-icon')).toHaveAttribute('data-kind', 'removed');
	// Back to Insights keeps the format.
	const back = page.locator('#main').getByRole('link', { name: 'Insights', exact: true });
	await expect(back).toHaveAttribute('href', `${PAGE}?format=singles`);
	await back.click();
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
});

test('a match opened from All changes links back to Matches', async ({ page }) => {
	await page.goto(`${PAGE}/history?format=singles`);
	await page.getByTestId('history-match-link').first().click();
	await expect(page).toHaveURL(/\/matches\/M-/);
	const back = page.locator('#main').getByRole('link', { name: 'Matches', exact: true });
	await expect(back).toHaveAttribute('href', `/players/${tamsin.code}/matches`);
});

test('a match opened from Insights links back to Matches', async ({ page }) => {
	await page.goto(`${PAGE}?format=singles`);
	await chart(page).getByRole('link', { name: '9 Nov 2026: 2.95, −0.05, Reliability New' }).focus();
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/matches\/M-/);
	const back = page.locator('#main').getByRole('link', { name: 'Matches', exact: true });
	await expect(back).toHaveAttribute('href', `/players/${tamsin.code}/matches`);
	// The browser's back button returns to Insights, with the format.
	await page.goBack();
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
});

test('a tap on a linked chart point opens its match', async ({ page }) => {
	await page.goto(PAGE);
	await chart(page).scrollIntoViewIfNeeded();
	const position = await chart(page).evaluate((figure) => {
		const svg = figure.querySelector('svg')!;
		const box = svg.getBoundingClientRect();
		// The newest linked point: her newest Doubles change is a recount, which has no match.
		const dots = svg.querySelectorAll('a circle[r="4"]');
		const dot = dots[dots.length - 1].getBoundingClientRect();
		return { x: dot.x - box.x + dot.width / 2, y: dot.y - box.y + dot.height / 2 };
	});
	await chart(page).getByRole('group').tap({ position });
	await expect(page).toHaveURL(/\/matches\/M-/);
});

for (const width of [320, 375]) {
	test(`fits Insights at ${width}px with the picker on one line and no sideways scroll`, async ({
		page
	}) => {
		await page.setViewportSize({ width, height: 800 });
		await page.goto(PAGE);
		await expect(stats(page)).toBeVisible();
		for (const group of await picker(page).getByRole('radiogroup').all()) {
			const tops = await group
				.getByRole('radio')
				.evaluateAll((radios) => radios.map((r) => Math.round(r.getBoundingClientRect().top)));
			expect(new Set(tops).size).toBe(1);
		}
		const scroll = await page.evaluate(
			() => document.documentElement.scrollWidth - document.documentElement.clientWidth
		);
		expect(scroll).toBe(0);
	});
}

// Partners (frontend#486): Insights links to the partner list, which goes back to Insights.
test('Insights links to the partner list, and its back link returns to Insights', async ({
	page
}) => {
	await page.goto(PAGE);
	const link = page.getByRole('link', { name: 'Partner stats' });
	await expect(link).toHaveAttribute('href', `${PAGE}/partners`);
	await link.click();
	await expect(page).toHaveURL(`${PAGE}/partners`);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	// The switcher is there with Doubles fixed and Singles off (frontend#620).
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
	await expect(picker(page).getByRole('radio', { name: 'Singles' })).toBeDisabled();
	const partners = page.getByRole('region', { name: 'Partners' });
	await expect(partners).toBeVisible();
	await expect(
		partners.getByText('Your record with each partner you have played doubles with.')
	).toBeVisible();
	await expect(partners.getByRole('link', { name: oren.displayName })).toHaveAttribute(
		'href',
		`/players/${oren.code}`
	);
	await expect(
		page.locator('#main').getByRole('link', { name: 'Insights', exact: true })
	).toHaveAttribute('href', PAGE);
	await page.locator('#main').getByRole('link', { name: 'Insights', exact: true }).click();
	await expect(page).toHaveURL(PAGE);
});

test('Partner stats shows only on Doubles, for you and for another player', async ({ page }) => {
	for (const path of [PAGE, `/players/${oren.code}/insights`]) {
		await page.goto(path);
		const link = page.getByRole('link', { name: 'Partner stats' });
		await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
		await expect(link).toHaveAttribute('href', `${path}/partners`);
		await picker(page).getByRole('radio', { name: 'Singles' }).click();
		await expect(link).toHaveCount(0);
	}
});

// The view switcher (frontend#620): the same control under the header on each page, and the pick
// goes with the player through ?format=.
test('the pick carries from Insights to Rating history, Compare and back', async ({ page }) => {
	await page.goto(PAGE);
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
	await page.getByRole('link', { name: 'All changes' }).click();
	await expect(page).toHaveURL(`${PAGE}/history?format=singles`);
	await expect(picker(page).getByRole('radio', { name: 'Singles' })).toBeChecked();
	await page.locator('#main').getByRole('link', { name: 'Insights', exact: true }).click();
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
	await expect(picker(page).getByRole('radio', { name: 'Singles' })).toBeChecked();

	// Compare reads the same address parameter, and changing it there changes the address.
	const compare = `/players/${oren.code}/compare`;
	await page.goto(`${compare}?format=singles`);
	await expect(picker(page).getByRole('radio', { name: 'Singles' })).toBeChecked();
	await picker(page).getByRole('radio', { name: 'Doubles' }).click();
	await expect(page).toHaveURL(compare);
	await expect(picker(page).getByRole('radio', { name: 'Doubles' })).toBeChecked();
});

test('Partners keeps Doubles fixed, even with Singles in the address', async ({ page }) => {
	await page.goto(`${PAGE}/partners?format=singles`);
	const switcher = picker(page);
	await expect(switcher.getByRole('radio', { name: 'Doubles' })).toBeChecked();
	await expect(switcher.getByRole('radio', { name: 'Singles' })).toBeDisabled();
	await expect(switcher.getByRole('radio', { name: 'Singles' })).toHaveAccessibleDescription(
		'Partners are for doubles'
	);
	await expect(page.getByRole('region', { name: 'Partners' })).toBeVisible();
	// It sits right after the header, before the first section.
	const order = await page
		.locator('#main')
		.locator('[data-testid="format-picker"], section')
		.first()
		.getAttribute('data-testid');
	expect(order).toBe('format-picker');
});

test('the time range narrows the chart, stays in the address and carries across a format pick', async ({
	page
}) => {
	// Her Doubles points are 10 to 17 November and her Singles points 7 and 9 November, so a month
	// back from 12 December keeps four Doubles points and no Singles one.
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto(PAGE);
	const range = page.getByRole('combobox', { name: 'Time range' });
	const points = chart(page).getByTestId('chart-point');
	await expect(range).toHaveValue('all');
	await expect(range.getByRole('option')).toHaveText(['All time', '1 month']);
	await expect(points).toHaveCount(6);

	await range.selectOption('1m');
	await expect(page).toHaveURL(`${PAGE}?range=1m`);
	await expect(points).toHaveCount(4);

	await page.reload();
	await expect(range).toHaveValue('1m');
	await expect(points).toHaveCount(4);

	// A format pick keeps the range. Singles has only its 16 November removal in the last month,
	// so there is a change but nothing to chart.
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(page).toHaveURL(`${PAGE}?format=singles&range=1m`);
	await expect(page.getByText('Nothing to chart in the last month.')).toBeVisible();
	await expect(page.getByText('No Singles rating changes in the last month.')).toHaveCount(0);
	await expect(chart(page)).toHaveCount(0);
	await expect(range).toHaveValue('1m');

	// All changes does not carry the range.
	await expect(page.getByRole('link', { name: 'All changes' })).toHaveAttribute(
		'href',
		`${PAGE}/history?format=singles`
	);

	await range.selectOption('all');
	await expect(page).toHaveURL(`${PAGE}?format=singles`);
	await expect(chart(page)).toHaveAttribute('data-format', 'singles');
});

// The summary, the table behind See the numbers and How this works (frontend#787). The table holds
// the same changes the points are drawn from, newest first.
// Where you stand has its own (frontend#366), so these look inside the rating history only.
const history = (page: Page) => page.getByTestId('player-rating-history');
const numbers = (page: Page) => history(page).getByTestId('chart-numbers');
const tableRows = (page: Page) =>
	numbers(page)
		.locator('tbody tr')
		.evaluateAll((rows) =>
			rows.map((row) => [...row.children].map((cell) => cell.textContent?.trim() ?? ''))
		);

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`See the numbers lists the chart's changes by keyboard (${colorScheme}, ${width}px)`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await page.goto(PAGE);
			await expect(chart(page)).toHaveAttribute('data-format', 'doubles');
			await expect(history(page).getByTestId('chart-summary')).toHaveText(
				/^The Doubles rating was \d\.\d\d on \d+ \w+ 2026 and \d\.\d\d on \d+ \w+ 2026\.$/
			);
			const table = numbers(page).getByRole('table', {
				name: 'Doubles rating changes, newest first'
			});
			await expect(table).toBeHidden();

			// Opens with Enter and closes with Space.
			const summary = numbers(page).locator('summary');
			await summary.focus();
			await page.keyboard.press('Enter');
			await expect(table).toBeVisible();
			const names = await chart(page)
				.getByRole('link')
				.evaluateAll((links) => links.map((link) => link.getAttribute('aria-label')));
			const rows = await tableRows(page);
			await expect(chart(page).getByTestId('chart-point')).toHaveCount(rows.length);
			// Every linked point has its row. The recount has no match, so no link and no name.
			expect(
				rows
					.filter(([, , change]) => change !== 'Recounted')
					.map(
						([date, rating, change, level]) => `${date}: ${rating}, ${change}, Reliability ${level}`
					)
			).toEqual(names.reverse());
			await expect(table.getByRole('rowheader')).toHaveCount(6);
			await expect(table.getByRole('columnheader')).toHaveText([
				'Date',
				'Rating',
				'Change',
				'Reliability'
			]);
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { include: '[data-testid="player-rating-history"]' });
			await page.keyboard.press('Space');
			await expect(table).toBeHidden();

			// How this works is reachable by keyboard after the numbers.
			await page.keyboard.press('Tab');
			const how = page.getByRole('link', { name: 'How this works (opens in a new tab)' });
			await expect(how).toBeFocused();
			await expect(how).toHaveAttribute('href', 'https://openpb.org/#how');
			await expect(how).toHaveAttribute('target', '_blank');
		});
	}
}

test('See the numbers follows the range and the format', async ({ page }) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	await page.goto(PAGE);
	await numbers(page).locator('summary').click();
	await expect(numbers(page).locator('tbody tr')).toHaveCount(6);
	await page.getByRole('combobox', { name: 'Time range' }).selectOption('1m');
	await expect(numbers(page).locator('tbody tr')).toHaveCount(4);
	await page.getByRole('combobox', { name: 'Time range' }).selectOption('all');
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(chart(page)).toHaveAttribute('data-format', 'singles');
	// The table stays open across the pick, now with the Singles changes.
	await expect(
		numbers(page).getByRole('table', { name: 'Singles rating changes, newest first' })
	).toBeVisible();
	// Singles: the removal is a row with no rating and no level, as in All changes.
	const rows = await tableRows(page);
	expect(
		rows.find((row) => row[2] === 'Removed')?.filter((_, index) => index !== 0 && index !== 2)
	).toEqual(['', '']);
});

test("another player's Insights has the same table, with unlinked points", async ({ page }) => {
	await page.goto(`/players/${oren.code}/insights`);
	await expect(chart(page)).toBeVisible();
	await expect(chart(page).getByRole('link')).toHaveCount(0);
	await numbers(page).locator('summary').click();
	await expect(numbers(page).getByRole('table')).toBeVisible();
	await expect(numbers(page).locator('tbody tr')).toHaveCount(
		await chart(page).getByTestId('chart-point').count()
	);
	await expectNoAxeViolations(page, { include: '[data-testid="player-rating-history"]' });
});

// Where you stand (frontend#366): on your own Insights only, from the percentile the mock sends
// for Tamsin's Doubles (a fixed made-up 64). Her Singles has none, so there the section has only her
// age group and division (frontend#1001, group-standing.spec.ts).
const standing = (page: Page) => page.getByRole('region', { name: 'Where you stand', exact: true });
const standingHeading = (page: Page) => page.getByRole('heading', { name: 'Where you stand' });

test('Where you stand shows first after the picker, and its bar goes with Singles and comes back', async ({
	page
}) => {
	await page.goto(PAGE);
	await expect(standing(page)).toBeVisible();
	await expect(standing(page).getByTestId('chart-summary').first()).toHaveText(
		'Your doubles rating is higher than 64% of ranked players.'
	);
	await expect(
		standing(page).getByRole('button', { name: 'Pilot rating, what this means' })
	).toHaveCount(1);
	await expect(standing(page).getByTestId('standing-marker')).toBeVisible();
	// The first section after the picker, before the rating history.
	const order = await page
		.locator('[data-testid="format-picker"], section')
		.evaluateAll((nodes) =>
			nodes.map((node) =>
				node.matches('[data-testid="format-picker"]')
					? 'picker'
					: (node.querySelector('h2')?.textContent?.trim() ?? '')
			)
		);
	expect(order.slice(order.indexOf('picker'), order.indexOf('picker') + 3)).toEqual([
		'picker',
		'Where you stand',
		'Rating history'
	]);

	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(chart(page)).toHaveAttribute('data-format', 'singles');
	await expect(standing(page).getByTestId('player-standing')).toHaveCount(0);
	await expect(standing(page).getByRole('link', { name: 'Rankings' })).toHaveCount(0);
	await picker(page).getByRole('radio', { name: 'Doubles' }).click();
	await expect(standing(page).getByTestId('player-standing')).toBeVisible();
});

test('Where you stand links to the Doubles rankings', async ({ page }) => {
	await page.goto(PAGE);
	const link = standing(page).getByRole('link', { name: 'Rankings' });
	// Doubles is the Players page's default, which it leaves out of the address.
	await expect(link).toHaveAttribute('href', '/players');
	await link.click();
	await expect(page).toHaveURL('/players');
});

test('Where you stand is not in the preview of your own Insights', async ({ page }) => {
	await page.goto(`${PAGE}?preview=1`);
	await expect(chart(page)).toBeVisible();
	await expect(standingHeading(page)).toHaveCount(0);
});

// The rating lookup sends Tamsin's 64 to every viewer, so another player opening her Insights gets
// the same percentile and still sees no section: only your own page shows it.
test("Where you stand is not on another player's Insights, though the percentile is sent", async ({
	page
}) => {
	await signOut(page);
	await signIn(page, 'kit@example.com', MOCK_PASSWORD);
	const sent = page.waitForResponse(
		(response) => response.url().includes(`/api/v1/players/${tamsin.code}/ratings`) && response.ok()
	);
	await page.goto(PAGE);
	const body = (await (await sent).json()) as { ratings: { doubles?: { percentile: number } } };
	expect(body.ratings.doubles?.percentile).toBe(64);
	await expect(page.getByRole('heading', { level: 1, name: 'Tamsin Vale' })).toBeVisible();
	await expect(chart(page)).toBeVisible();
	await expect(standingHeading(page)).toHaveCount(0);
});

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`Where you stand opens its numbers by keyboard and fits (${colorScheme}, ${width}px)`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await page.goto(PAGE);
			await expect(standing(page)).toBeVisible();
			const table = standing(page).getByRole('table', {
				name: 'Your doubles rating against ranked players'
			});
			await expect(table).toBeHidden();
			await standing(page).locator('summary').focus();
			await page.keyboard.press('Enter');
			await expect(table).toBeVisible();
			await expect(table.getByRole('rowheader')).toHaveText('Doubles');
			await expect(table.getByRole('cell')).toHaveText('64%');
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, {
				include: 'section:has([data-testid="player-standing"])'
			});
		});
	}
}

// How you play (frontend#788): close games and points won in the picked format, on Tamsin's own
// Insights only. The mock works them out from her confirmed matches with no hold.
const howYouPlay = (page: Page) => page.getByRole('region', { name: 'How you play', exact: true });
const howYouPlayHeading = (page: Page) => page.getByRole('heading', { name: 'How you play' });
const group = (page: Page, name: string) =>
	howYouPlay(page).getByRole('group', { name, exact: true });
const pointsDots = (page: Page) => page.getByTestId('points-dot');
const CLOSE_DOUBLES = 'You won 5 of 8 close games (62.5%).';
const POINTS_DOUBLES = 'You won 54.0% of the points in your Doubles matches.';
/** The format of each request for the insights summary, from now on. */
function summaryReads(page: Page): (string | null)[] {
	const reads: (string | null)[] = [];
	page.on('request', (request) => {
		const { pathname, searchParams } = new URL(request.url());
		if (pathname === '/api/v1/me/insights/summary') reads.push(searchParams.get('format'));
	});
	return reads;
}

test('How you play comes after Stats and follows the format, with one read per format', async ({
	page
}) => {
	// The mock's matches are in 2026, and the season recap (frontend#807) is by the year.
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	const reads = summaryReads(page);
	await page.goto(PAGE);
	const close = group(page, 'Close games').getByTestId('chart-summary');
	const points = group(page, 'Points won').getByTestId('chart-summary');
	await expect(close).toHaveText(CLOSE_DOUBLES);
	await expect(points).toHaveText(POINTS_DOUBLES);
	await expect(pointsDots(page)).toHaveCount(9);
	// The way to the season recap loads on its own.
	await expect(page.getByRole('heading', { name: 'Season recap' })).toBeVisible();
	const titles = await page.locator('#main section h2').allTextContents();
	expect(titles.map((title) => title.trim()).slice(-10)).toEqual([
		'Stats',
		'Results against your rating',
		'Highlights',
		'Match map',
		'How you play',
		'When you play',
		'Milestones',
		'Opponents you meet most',
		'Season recap',
		'Community'
	]);

	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(close).toHaveText('You won 4 of 5 close games (80.0%).');
	await expect(points).toHaveText('You won 55.2% of the points in your Singles matches.');
	await expect(pointsDots(page)).toHaveCount(8);
	await picker(page).getByRole('radio', { name: 'Doubles' }).click();
	await expect(close).toHaveText(CLOSE_DOUBLES);
	await expect(pointsDots(page)).toHaveCount(9);
	expect(reads).toEqual(['doubles', 'singles']);
});

test("Points won agrees with the points in the player's own matches, and a dot opens its match", async ({
	page
}) => {
	await page.goto(PAGE);
	await pointsDots(page).last().focus();
	await expect(pointsDots(page).last()).toHaveAccessibleName(
		'8 Nov 2026: 46.4% of points, 13 to 15, 54.5% over the last 5 matches'
	);
	await page.keyboard.press('Home');
	await expect(pointsDots(page).first()).toBeFocused();
	await expect(group(page, 'Points won').getByTestId('chart-tooltip')).toContainText(
		/17 Sept? 2026/
	);
	await page.keyboard.press('Enter');
	await expect(page).toHaveURL(/\/matches\/M-/);
});

test('a tap on a Points won dot opens its match', async ({ page }) => {
	await page.goto(PAGE);
	const figure = page.getByTestId('points-won');
	await figure.scrollIntoViewIfNeeded();
	const position = await figure.evaluate((element) => {
		const box = element.querySelector('svg')!.getBoundingClientRect();
		const dot = element.querySelectorAll('a circle[r="4"]')[2].getBoundingClientRect();
		return { x: dot.x - box.x + dot.width / 2, y: dot.y - box.y + dot.height / 2 };
	});
	const match = await pointsDots(page).nth(2).getAttribute('href');
	await figure.getByRole('group').tap({ position });
	await expect(page).toHaveURL(match!);
});

test('How you play says when there is no match in the format, with Record a match', async ({
	page
}) => {
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			for (const match of state.matches) if (match.format === 'doubles') match.status = 'voided';
		})
	);
	await page.goto(PAGE);
	await expect(
		howYouPlay(page).getByText('You have no Doubles matches that count yet.')
	).toBeVisible();
	await expect(howYouPlay(page).getByRole('link', { name: 'Record a match' })).toHaveAttribute(
		'href',
		'/record'
	);
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(pointsDots(page)).toHaveCount(8);
});

test('How you play says it failed on its own, and loads on Try again', async ({ page }) => {
	await page.evaluate(() => window.__openMock!.failNext('GET', '/api/v1/me/insights/summary', 500));
	// In the app, since a page load would forget the failure asked for.
	await page.getByRole('link', { name: 'Insights' }).click();
	await expect(chart(page)).toBeVisible();
	await expect(howYouPlay(page).getByText("How you play didn't load.")).toBeVisible();
	await howYouPlay(page).getByRole('button', { name: 'Try again' }).click();
	await expect(group(page, 'Close games').getByTestId('chart-summary')).toHaveText(CLOSE_DOUBLES);
	await expect(howYouPlay(page)).toBeFocused();
});

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`How you play opens its numbers by keyboard and fits (${colorScheme}, ${width}px)`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await page.goto(PAGE);
			await expect(pointsDots(page)).toHaveCount(9);
			for (const [name, first] of [
				['Close games', 'Won 5'],
				['Points won', '8 Nov 2026 13 to 15 46.4% 54.5%'],
				['Streaks', '8 Nov 2026 Lost'],
				['Doubles and singles', 'Doubles 213 122 90 51.5%']
			]) {
				const table = group(page, name).getByRole('table');
				await expect(table).toBeHidden();
				await group(page, name).locator('summary').focus();
				await page.keyboard.press('Enter');
				await expect(table).toBeVisible();
				await expect(table.getByRole('row').nth(1)).toHaveText(
					new RegExp(first.split(' ').join('\\s*'))
				);
			}
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { include: 'section:has([data-testid="points-won"])' });
		});
	}
}

// Comebacks and Deciding games (frontend#918), in the same section. The mock has too few of each.
const partSummary = (page: Page, name: string) => group(page, name).getByTestId('chart-summary');

test('Comebacks and Deciding games come after Close games, and say what is still missing', async ({
	page
}) => {
	await page.goto(PAGE);
	const comebacks = group(page, 'Comebacks');
	const deciding = group(page, 'Deciding games');
	await expect(comebacks).toContainText('You have won 2 of 3 matches where you lost game 1.');
	await expect(comebacks).toContainText('Your record shows here after 2 more.');
	await expect(deciding).toContainText('You have played 3 deciding games and won 2.');
	const titles = await howYouPlay(page).getByRole('heading', { level: 3 }).allTextContents();
	expect(titles.map((title) => title.trim()).slice(0, 4)).toEqual([
		'Close games',
		'Comebacks',
		'Deciding games',
		'Points won'
	]);
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(comebacks).toContainText('You have won 1 of 2 matches where you lost game 1.');
	await expect(deciding).toContainText('You have played 3 deciding games and won 3.');
});

test('Comebacks and Deciding games follow the format, with no more reads', async ({ page }) => {
	await seedThreeGameMatches(page);
	const reads = summaryReads(page);
	await page.goto(PAGE);
	await expect(partSummary(page, 'Comebacks')).toHaveText(COMEBACKS.doubles);
	await expect(partSummary(page, 'Deciding games')).toHaveText(DECIDING.doubles);
	await expect(partSummary(page, 'Close games')).toHaveText(CLOSE_DOUBLES);
	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(partSummary(page, 'Comebacks')).toHaveText(COMEBACKS.singles);
	await expect(partSummary(page, 'Deciding games')).toHaveText(DECIDING.singles);
	expect(reads).toEqual(['doubles', 'singles']);
});

test('a player with only best of 1 matches sees why neither has anything yet', async ({ page }) => {
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			for (const match of state.matches) {
				match.bestOf = 1;
				match.games = match.games.slice(0, 1);
			}
		})
	);
	await page.goto(PAGE);
	const comebacks = group(page, 'Comebacks');
	await expect(comebacks).toContainText(
		'So far, you have no best of 3 or best of 5 Doubles matches where you lost game 1.'
	);
	await expect(comebacks).toContainText("Best of 1 matches don't count here.");
	const deciding = group(page, 'Deciding games');
	await expect(deciding).toContainText('You have no deciding Doubles games yet.');
	await expect(deciding).toContainText("Best of 1 matches don't have one.");
});

test('an answer from before Comebacks and Deciding games keeps the rest of the section', async ({
	page
}) => {
	// The mock worker answers in the page, so take the two parts out there.
	await page.addInitScript(() => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const response = await real(input, init);
			const url = input instanceof Request ? input.url : String(input);
			if (!url.includes('/me/insights/summary')) return response;
			const { comebacks, deciding_games, ...earlier } = await response.json();
			(window as unknown as { taken: boolean }).taken = !!comebacks && !!deciding_games;
			return Response.json(earlier);
		};
	});
	await page.goto(PAGE);
	await expect(partSummary(page, 'Close games')).toHaveText(CLOSE_DOUBLES);
	await expect(pointsDots(page)).toHaveCount(9);
	expect(await page.evaluate(() => (window as unknown as { taken: boolean }).taken)).toBe(true);
	await expect(group(page, 'Comebacks')).toHaveCount(0);
	await expect(group(page, 'Deciding games')).toHaveCount(0);
	await expect(howYouPlay(page).getByRole('alert')).toHaveCount(0);
});

for (const colorScheme of ['light', 'dark'] as const) {
	for (const width of [320, 375, 1280]) {
		test(`Comebacks and Deciding games open their numbers by keyboard and fit (${colorScheme}, ${width}px)`, async ({
			page
		}) => {
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await seedThreeGameMatches(page);
			await page.goto(PAGE);
			for (const [name, table, rows] of [
				['Comebacks', 'Doubles matches where you lost game 1', ['Won 4', 'In all 5']],
				['Deciding games', 'Deciding games in your Doubles matches', ['Won 4', 'Lost 2']]
			] as const) {
				await expect(group(page, name).getByRole('figure').locator('rect')).toHaveCount(2);
				await group(page, name).locator('summary').focus();
				await page.keyboard.press('Enter');
				const numbers = group(page, name).getByRole('table', { name: table });
				await expect(numbers).toBeVisible();
				for (const [index, row] of rows.entries()) {
					await expect(numbers.getByRole('row').nth(index + 1)).toHaveText(
						new RegExp(row.split(' ').join('\\s*'))
					);
				}
			}
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, { include: 'section:has([data-testid="comebacks"])' });
		});
	}
}

// Streaks, Variety of play and Doubles and singles (frontend#789), in the same section.
const streakMarks = (page: Page) => page.getByTestId('streak-mark');
const SPLIT = 'You won 51.5% of the points in Doubles and 55.2% in Singles.';

test('Streaks and Variety follow the format, and Doubles and singles holds both, with no more reads', async ({
	page
}) => {
	const reads = summaryReads(page);
	const statsReads: string[] = [];
	page.on('request', (request) => {
		const { pathname } = new URL(request.url());
		if (pathname.endsWith(`/players/${tamsin.code}/stats`)) statsReads.push(pathname);
	});
	await page.goto(PAGE);
	const streaks = group(page, 'Streaks').getByTestId('chart-summary');
	const variety = group(page, 'Variety of play');
	const split = group(page, 'Doubles and singles').getByTestId('chart-summary');
	await expect(streaks).toHaveText(
		'Your best run is 4 wins in a row, and your latest run is 1 loss.'
	);
	await expect(streakMarks(page)).toHaveText(['W', 'W', 'W', 'L', 'W', 'W', 'W', 'W', 'L']);
	await expect(variety).toContainText(/Partners\s*5\s*Opponents\s*7/);
	await expect(split).toHaveText(SPLIT);

	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(streaks).toHaveText(
		'Your best run is 6 wins in a row, and your latest run is 1 win.'
	);
	await expect(variety).not.toContainText('Partners');
	await expect(variety).toContainText(/Opponents\s*6/);
	await expect(split).toHaveText(SPLIT);
	// Stats and Points won say the same share for Singles.
	await expect(stats(page)).toContainText('55.2%');
	expect(reads).toEqual(['doubles', 'singles']);
	expect(statsReads).toHaveLength(1);
});

test('the streak marks are one tab stop, and a mark opens its match', async ({ page }) => {
	await page.goto(PAGE);
	const marks = streakMarks(page);
	await expect(marks).toHaveCount(9);
	await group(page, 'Points won').locator('summary').focus();
	await page.keyboard.press('Tab');
	// The group's share button comes first (frontend#805).
	await expect(page.getByRole('button', { name: 'Share your best run' })).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(marks.last()).toBeFocused();
	await expect(marks.last()).toHaveAccessibleName('8 Nov 2026: Lost');
	await page.keyboard.press('Home');
	await expect(marks.first()).toBeFocused();
	await page.keyboard.press('Tab');
	await expect(group(page, 'Streaks').locator('summary')).toBeFocused();
	const match = await marks.nth(2).getAttribute('href');
	await marks.nth(2).tap();
	await expect(page).toHaveURL(match!);
});

test('a match with no winner is a "-" and leaves no latest run', async ({ page }) => {
	await page.evaluate(() =>
		window.__openMock!.edit((state) => {
			for (const match of state.matches) {
				if (match.format !== 'doubles' || match.playedOn !== '2026-11-08') continue;
				match.games = [
					{ ...match.games[0], a: 11, b: 9 },
					{ ...match.games[0], a: 9, b: 11 }
				];
			}
		})
	);
	await page.goto(PAGE);
	await expect(streakMarks(page).last()).toHaveText('-');
	await expect(streakMarks(page).last()).toHaveAccessibleName('8 Nov 2026: No winner');
	await expect(group(page, 'Streaks').getByTestId('chart-summary')).toHaveText(
		'Your best run is 4 wins in a row.'
	);
});

test('Doubles and singles points to Stats after a failure, and follows its Try again', async ({
	page
}) => {
	// Home reads the same stats, so let it finish first, or its read takes the failure.
	const link = page.getByRole('link', { name: 'Insights' });
	await expect(link).toBeVisible();
	await page.evaluate(
		(path) => window.__openMock!.failNext('GET', path, 500),
		`/api/v1/players/${tamsin.code}/stats`
	);
	await link.click();
	const split = group(page, 'Doubles and singles');
	await expect(split).toContainText("Your stats didn't load. Try again under Stats.");
	await expect(split.getByRole('button')).toHaveCount(0);
	await page
		.getByRole('region', { name: 'Stats' })
		.getByRole('button', { name: 'Try again' })
		.click();
	await expect(split.getByTestId('chart-summary')).toHaveText(SPLIT);
});

test('How you play is not in the preview of your own Insights, which does not ask for it', async ({
	page
}) => {
	const reads = summaryReads(page);
	await page.goto(`${PAGE}?preview=1`);
	await expect(chart(page)).toBeVisible();
	await expect(stats(page).first()).toBeVisible();
	await expect(howYouPlayHeading(page)).toHaveCount(0);
	expect(reads).toEqual([]);
});

// The backend would answer with the viewer's own matches, so the page must not ask.
test("How you play is not on another player's Insights, which does not ask for it", async ({
	page
}) => {
	const reads = summaryReads(page);
	await page.goto(`/players/${oren.code}/insights`);
	await expect(chart(page)).toBeVisible();
	await expect(stats(page).first()).toBeVisible();
	await expect(howYouPlayHeading(page)).toHaveCount(0);
	expect(reads).toEqual([]);
});

// When you play (frontend#790): the days Tamsin played, on her own Insights only. The mock counts
// her confirmed matches with no hold, all in 2026, so the clock is fixed near them.
const activity = (page: Page) => page.getByRole('region', { name: 'When you play', exact: true });
// 14 of the older matches and three newer ones, each on its own day, 5 of them on a Sunday.
const DAYS = 17;
const SUMMARY = `You played on ${DAYS} days in the last year. Busiest day: Sunday.`;
const activityHeading = (page: Page) => page.getByRole('heading', { name: 'When you play' });
const playedDays = (page: Page) =>
	activity(page).locator('[data-testid="activity-day"]:not([data-level="none"])');
/** Each request for the days played, from now on. */
function activityReads(page: Page): string[] {
	const reads: string[] = [];
	page.on('request', (request) => {
		if (request.url().includes('/me/insights/activity')) reads.push(request.url());
	});
	return reads;
}

test('When you play is near the end of your own Insights, and a format pick leaves it alone', async ({
	page
}) => {
	await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
	const reads = activityReads(page);
	await page.goto(PAGE);
	const summary = activity(page).getByTestId('chart-summary');
	await expect(summary).toHaveText(SUMMARY);
	// The way to the season recap (frontend#807) loads on its own.
	await expect(page.getByRole('heading', { name: 'Season recap' })).toBeVisible();
	const titles = await page.locator('#main section h2').allTextContents();
	expect(titles.map((title) => title.trim()).slice(-5)).toEqual([
		'When you play',
		'Milestones',
		'Opponents you meet most',
		'Season recap',
		'Community'
	]);
	await expect(activity(page).getByRole('button', { name: /Pilot rating/ })).toHaveCount(0);
	expect(reads).toHaveLength(1);

	await picker(page).getByRole('radio', { name: 'Singles' }).click();
	await expect(chart(page)).toHaveAttribute('data-format', 'singles');
	await expect(summary).toHaveText(SUMMARY);
	expect(reads).toHaveLength(1);
});

for (const colorScheme of ['light', 'dark'] as const) {
	for (const [width, months] of [
		[320, 3],
		[375, 6],
		[1280, 12]
	]) {
		test(`When you play opens its numbers by keyboard and fits (${colorScheme}, ${width}px)`, async ({
			page
		}) => {
			await page.clock.setFixedTime(new Date('2026-12-12T12:00:00Z'));
			await page.emulateMedia({ colorScheme });
			await page.setViewportSize({ width, height: 900 });
			await page.goto(PAGE);
			const note = activity(page).getByTestId('activity-note');
			if (months === 12)
				await expect(note).toHaveText(
					'Pending, disputed, voided and on hold matches are left out. Singles and doubles are counted together.'
				);
			else await expect(note).toContainText(`The calendar shows the last ${months} months.`);

			const table = activity(page).getByRole('table', { name: 'Days you played in the last year' });
			await expect(table).toBeHidden();
			await activity(page).locator('summary').focus();
			await page.keyboard.press('Enter');
			await expect(table).toBeVisible();
			await expect(table.getByRole('columnheader')).toHaveText(['Date', 'Matches']);
			await expect(table.getByRole('rowheader').first()).toHaveText('Sun 8 Nov 2026');
			// The whole year at every width, and the drawing agrees where it draws the whole year.
			await expect(table.getByRole('rowheader')).toHaveCount(DAYS);
			if (months === 12) await expect(playedDays(page)).toHaveCount(DAYS);
			await expectNoSidewaysScroll(page);
			await expectNoAxeViolations(page, {
				include: 'section:has([data-testid="activity-calendar"])'
			});
		});
	}
}

test('When you play is not in the preview of your own Insights, which does not ask for it', async ({
	page
}) => {
	const reads = activityReads(page);
	await page.goto(`${PAGE}?preview=1`);
	await expect(chart(page)).toBeVisible();
	await expect(stats(page).first()).toBeVisible();
	await expect(activityHeading(page)).toHaveCount(0);
	expect(reads).toEqual([]);
});

// The backend would answer with the viewer's own days, so the page must not ask.
test("When you play is not on another player's Insights, which does not ask for it", async ({
	page
}) => {
	const reads = activityReads(page);
	await page.goto(`/players/${oren.code}/insights`);
	await expect(chart(page)).toBeVisible();
	await expect(stats(page).first()).toBeVisible();
	await expect(activityHeading(page)).toHaveCount(0);
	expect(reads).toEqual([]);
});
