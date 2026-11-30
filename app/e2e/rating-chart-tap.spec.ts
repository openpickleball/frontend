import type { Page } from '@playwright/test';
import { buildCode } from '../src/lib/domain/codes';
import { MOCK_PASSWORD, VERIFIED_EMAIL } from '../src/lib/mocks/fixtures';
import { expect, test } from './fixtures';
import { signIn } from './helpers';

// Runs against PUBLIC_API_MOCK=all on the Pixel 7 project, which has a touch screen. Signed in as
// player@example.com (Tamsin Vale), whose mixed doubles change of 17 Nov came from her made-up
// match of 15 Oct.

async function centerOf(page: Page, index: number) {
	const chart = page.getByTestId('rating-chart');
	return chart.evaluate((figure, i) => {
		const svg = figure.querySelector('svg')!;
		const box = svg.getBoundingClientRect();
		const dot = svg.querySelectorAll('circle[r="4"]')[i].getBoundingClientRect();
		return { x: dot.x - box.x + dot.width / 2, y: dot.y - box.y + dot.height / 2 };
	}, index);
}

test('a tap on a linked point opens its match', async ({ page }) => {
	await signIn(page, VERIFIED_EMAIL, MOCK_PASSWORD);
	await page.goto('/ratings');
	const chart = page.getByTestId('rating-chart');
	// It opens on Singles, a main format. Her linked points are in mixed doubles.
	await expect(chart).toHaveAttribute('data-format', 'singles');
	await page.getByRole('radio', { name: 'Mixed doubles' }).click();
	await expect(chart).toHaveAttribute('data-format', 'mixed_doubles');
	await chart.scrollIntoViewIfNeeded();
	// The newest of the three mixed doubles points.
	const position = await centerOf(page, 2);
	await chart.getByRole('group').tap({ position });
	await expect(page).toHaveURL(`/matches/${buildCode('match', 'ZZZ00000004')}`);
});
